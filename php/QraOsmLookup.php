<?php
declare(strict_types=1);

namespace QraOsm;

// 2-, 4- or 6-character Maidenhead locator -> code(s), read from a .bin file: qra_osm.bin (DXCC entities),
// cq_osm.bin (CQ zones) or itu_osm.bin (ITU zones). Format: README.md of Maidenhead-DXCC_osm.
// One lookup reads one row index entry and one row (~25 runs); the combination table is loaded on first use.
final class QraOsmLookup
{
    /** @var resource */
    private $fh;
    private int $rows;
    private int $nCombos;
    private int $comboOff;
    private int $rowsOff;
    /** @var array<int, list<int>>|null */
    private ?array $combos = null;
    /** QRA6RLE2: rows per group, group offsets, data start, the rows of the last decoded group */
    private int $k = 0;
    /** @var list<int> */
    private array $groupStart = [];
    private int $dataOff = 0;
    /** @var array<int, array{0:list<int>,1:list<int>}> */
    private array $rowCache = [];

    public function __construct(string $file)
    {
        $fh = @fopen($file, 'rb');
        if ($fh === false) {
            throw new \RuntimeException('cannot open ' . $file);
        }
        $h = (string) fread($fh, 24);
        $magic = substr($h, 0, 8);
        if (strlen($h) !== 24 || ($magic !== 'QRA6RLE1' && $magic !== 'QRA6RLE2')) {
            fclose($fh);
            throw new \RuntimeException('not a QRA6RLE file: ' . $file);
        }
        $this->fh = $fh;
        if ($magic === 'QRA6RLE1') {
            $v = unpack('Vrows/Vcombos/Vcoff/Vroff', substr($h, 8));
            $this->rows = (int) $v['rows'];
            $this->nCombos = (int) $v['combos'];
            $this->comboOff = (int) $v['coff'];
            $this->rowsOff = (int) $v['roff'];
        } else {
            $v = unpack('Vrows/Vcombos/Vk/Vgroups', substr($h, 8));
            $this->rows = (int) $v['rows'];
            $this->nCombos = (int) $v['combos'];
            $this->k = (int) $v['k'];
            $ng = (int) $v['groups'];
            $this->groupStart = array_values(unpack('V*', (string) fread($fh, 4 * ($ng + 1))));
            $this->dataOff = 24 + 4 * ($ng + 1);
            $this->comboOff = $this->dataOff + $this->groupStart[$ng];
            $this->rowsOff = -1;
        }
    }

    private static function varint(string $s, int &$p): int
    {
        $v = 0;
        $sh = 0;
        do {
            $b = ord($s[$p++]);
            $v |= ($b & 127) << $sh;
            $sh += 7;
        } while ($b >= 128);
        return $v;
    }

    private function loadCombos(): void
    {
        fseek($this->fh, $this->comboOff);
        $s = (string) stream_get_contents($this->fh);
        $p = 0;
        $this->combos = [];
        for ($i = 1; $i <= $this->nCombos; $i++) {
            $n = self::varint($s, $p);
            $c = [];
            for ($k = 0; $k < $n; $k++) {
                $c[] = self::varint($s, $p);
            }
            $this->combos[$i] = $c;
        }
    }

    private static ?self $shared = null;
    private static bool $sharedTried = false;

    /** the instance over ../data/qra_osm.bin, or null when the file is missing / unreadable */
    public static function shared(): ?self
    {
        if (!self::$sharedTried) {
            self::$sharedTried = true;
            try {
                self::$shared = new self(__DIR__ . '/../data/qra_osm.bin');
            } catch (\Throwable $e) {
                self::$shared = null;
            }
        }
        return self::$shared;
    }

    /**
     * Is the locator (6, 8 or 10 characters; the first 6 count) inside the DXCC entity?
     * true / false, or null when it cannot be checked (no qra_osm.bin) -- callers then do not block.
     */
    public static function inEntity(string $locator, string $entity): ?bool
    {
        $q = self::shared();
        if ($q === null) {
            return null;
        }
        $entity = trim($entity);
        if ($entity === '' || !ctype_digit($entity)) {
            return false;
        }
        return in_array((int) $entity, $q->lookup(substr(strtoupper(trim($locator)), 0, 6)), true);
    }

    /**
     * The cell range [x0, x1, y0, y1] (x0 <= x < x1) of a 2-character field, a 4-character square or a 6-character
     * cell (8 / 10 characters: the first 6 count); null when the locator is invalid.
     * @return array{0:int,1:int,2:int,3:int}|null
     */
    public static function cellRange(string $loc): ?array
    {
        $l = strtoupper(trim($loc));
        if (preg_match('/^[A-R]{2}$/', $l) === 1) {
            $x = (ord($l[0]) - 65) * 240;
            $y = (ord($l[1]) - 65) * 240;
            return [$x, $x + 240, $y, $y + 240];
        }
        if (preg_match('/^[A-R]{2}[0-9]{2}$/', $l) === 1) {
            $x = (ord($l[0]) - 65) * 240 + (int) $l[2] * 24;
            $y = (ord($l[1]) - 65) * 240 + (int) $l[3] * 24;
            return [$x, $x + 24, $y, $y + 24];
        }
        if (preg_match('/^[A-R]{2}[0-9]{2}[A-X]{2}(?:[0-9]{2}(?:[A-X]{2})?)?$/', $l) !== 1) {
            return null;
        }
        $c = self::cellXY(substr($l, 0, 6));
        return [$c[0], $c[0] + 1, $c[1], $c[1] + 1];
    }

    /** @return array{0:int,1:int}|null */
    public static function cellXY(string $loc): ?array
    {
        $l = strtoupper(trim($loc));
        if (preg_match('/^[A-R]{2}[0-9]{2}[A-X]{2}$/', $l) !== 1) {
            return null;
        }
        return [(ord($l[0]) - 65) * 240 + (int) $l[2] * 24 + ord($l[4]) - 65,
                (ord($l[1]) - 65) * 240 + (int) $l[3] * 24 + ord($l[5]) - 65];
    }

    /**
     * Row $y as segments covering x = 0..4319 west to east: [east ends (+1), combo ids]; combo 0 = no code.
     * @return array{0:list<int>,1:list<int>}
     */
    private function segments(int $y): array
    {
        if (isset($this->rowCache[$y])) {
            return $this->rowCache[$y];
        }
        if ($this->rowsOff >= 0) {   // QRA6RLE1: one row
            fseek($this->fh, 24 + 4 * $y);
            $se = unpack('Va/Vb', (string) fread($this->fh, 8));
            $e = [];
            $c = [];
            $x = 0;
            if ($se['b'] > $se['a']) {
                fseek($this->fh, $this->rowsOff + $se['a']);
                $s = (string) fread($this->fh, $se['b'] - $se['a']);
                $p = 0;
                $n = self::varint($s, $p);
                for ($i = 0; $i < $n; $i++) {
                    $sk = self::varint($s, $p);
                    $len = self::varint($s, $p);
                    $cid = self::varint($s, $p);
                    if ($sk > 0) {
                        $x += $sk;
                        $e[] = $x;
                        $c[] = 0;
                    }
                    $x += $len;
                    $e[] = $x;
                    $c[] = $cid;
                }
            }
            if ($x < 4320) {
                $e[] = 4320;
                $c[] = 0;
            }
            return [$e, $c];
        }
        $g = intdiv($y, $this->k);   // QRA6RLE2: decode the group of the row, keep its rows
        fseek($this->fh, $this->dataOff + $this->groupStart[$g]);
        $s = @gzinflate((string) fread($this->fh, $this->groupStart[$g + 1] - $this->groupStart[$g]));
        if ($s === false) {
            throw new \RuntimeException('QRA6RLE2: damaged row group ' . $g);
        }
        $this->rowCache = [];
        $p = 0;
        $prev = null;
        $y1 = min(($g + 1) * $this->k, $this->rows);
        for ($yy = $g * $this->k; $yy < $y1; $yy++) {
            $e = [];
            $c = [];
            if ($prev === null) {
                $n = self::varint($s, $p);
                $x = 0;
                for ($i = 0; $i < $n; $i++) {
                    $x += self::varint($s, $p);
                    $e[] = $x;
                    $c[] = self::varint($s, $p);
                }
            } else {
                $op = self::varint($s, $p);
                if ($op === 3) {
                    [$e, $c] = $prev;
                } else {
                    $i = 0;
                    $x = 0;
                    while ($op !== 4) {
                        $n = self::varint($s, $p);
                        if ($op === 0) {
                            for ($k = 0; $k < $n; $k++, $i++) {
                                $z = self::varint($s, $p);
                                $x = $prev[0][$i] + (($z & 1) ? -(($z + 1) >> 1) : ($z >> 1));
                                $e[] = $x;
                                $c[] = $prev[1][$i];
                            }
                        } elseif ($op === 1) {
                            $i += $n;
                        } else {
                            for ($k = 0; $k < $n; $k++) {
                                $x += self::varint($s, $p);
                                $e[] = $x;
                                $c[] = self::varint($s, $p);
                            }
                        }
                        $op = self::varint($s, $p);
                    }
                }
            }
            $prev = [$e, $c];
            $this->rowCache[$yy] = $prev;
        }
        return $this->rowCache[$y];
    }

    /** @return list<int> */
    private function comboCodes(int $cid): array
    {
        if ($this->combos === null) {
            $this->loadCombos();
        }
        return $this->combos[$cid] ?? [];
    }

    /** codes of the field / square / cell (2, 4 or 6 characters; of 8 or 10 the first 6 count): every code whose
     *  area it overlaps, sorted; [] = none / invalid. @return list<int> */
    public function lookup(string $loc): array
    {
        $r = self::cellRange($loc);
        if ($r === null) {
            return [];
        }
        [$x0, $x1, $y0, $y1] = $r;
        $out = [];
        for ($y = $y0; $y < $y1 && $y < $this->rows; $y++) {
            [$e, $c] = $this->segments($y);
            $st = 0;
            foreach ($e as $i => $end) {
                if ($st >= $x1) {
                    break;
                }
                if ($end > $x0 && $c[$i] > 0) {
                    foreach ($this->comboCodes($c[$i]) as $code) {
                        $out[$code] = true;
                    }
                }
                $st = $end;
            }
        }
        $out = array_keys($out);
        sort($out);
        return $out;
    }
}
