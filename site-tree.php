<?php
/* MindCraft's website map: the real folders and files under one web address, so a map is built from where things
   physically live (folders = sections, files = pages), not guessed from links.
   Read-only. Takes one thing from the request: ?path=/some/folder/ (a path on this server).
   Never lists: names starting with . _ @, settings and private folders, settings/secret files; never reads a file's
   contents (only its size, date and, for scripts and styles, a fingerprint so copies of one shared file can be matched). */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');

$doc = rtrim(str_replace('\\', '/', (string) ($_SERVER['DOCUMENT_ROOT'] ?? '')), '/');
$path = '/' . trim(str_replace('\\', '/', (string) ($_GET['path'] ?? '/')), '/');
if ($doc === '' || !is_dir($doc)) { http_response_code(500); echo '{"error":"no web root"}'; exit; }
if (str_contains($path, '..') || str_contains($path, "\0")) { http_response_code(400); echo '{"error":"bad path"}'; exit; }

$SKIP_DIRS = ['node_modules', 'vendor', 'data', 'private', 'models', 'upstream', 'libraries', 'plans', 'staff-lists', 'projects',
              'sites', 'engines', 'build', 'bench', 'logs', 'cache', 'tmp', 'temp', 'backups', 'backup', 'phpmyadmin', 'cgi-bin'];
$EXT = '/\.(html?|php|md|m?js|css)$/i';
$SECRET = '/(^|[-_.])(config|settings?|secrets?|credentials?|passwords?|private)([-_.]|$)|\.server\.php$|\.account\.php$|^env\b/i';
$MAX = 6000; $PER_DIR = 500; $DEPTH = 8; $VISITS = 20000;   // (folders looked into: build output can hold tens of thousands)

$parts = array_values(array_filter(explode('/', $path), 'strlen'));
foreach ($parts as $p) if ($p[0] === '.' || $p[0] === '_' || $p[0] === '@' || in_array(strtolower($p), $SKIP_DIRS, true)) { http_response_code(403); echo '{"error":"not listed"}'; exit; }
$base = $doc . ($parts ? '/' . implode('/', $parts) : '');
if (!is_dir($base)) { http_response_code(404); echo '{"error":"no such folder"}'; exit; }

$files = []; $seen = []; $cut = [];
// level by level (every app's top before anyone's deep build output), so a cut only trims the deepest corners
$queue = [['', 0]]; $qi = 0;
while ($qi < count($queue)) {
  [$rel, $depth] = $queue[$qi++];
  if (--$VISITS < 0) { if (count($cut) < 60) $cut[] = $rel === '' ? '(top)' : $rel; continue; }
  $abs = $base . ($rel === '' ? '' : '/' . $rel);
  $names = @scandir($abs); if ($names === false) continue;
  $n = 0;
  foreach ($names as $f) {
    if ($f === '.' || $f === '..' || $f[0] === '.' || $f[0] === '_' || $f[0] === '@') continue;
    $r = $rel === '' ? $f : "$rel/$f"; $a = "$abs/$f";
    if (is_dir($a)) {
      if (in_array(strtolower($f), $SKIP_DIRS, true)) continue;
      if ($depth >= $DEPTH) { if (count($cut) < 60) $cut[] = $r; continue; }
      $queue[] = [$r, $depth + 1]; continue;
    }
    if (!preg_match($EXT, $f) || preg_match($SECRET, $f)) continue;
    if (count($files) >= $MAX) { if (count($cut) < 60) $cut[] = $rel === '' ? '(top)' : $rel; break; }
    if (++$n > $PER_DIR) { if (count($cut) < 60) $cut[] = $rel === '' ? '(top)' : $rel; break; }
    $s = @filesize($a); $e = ['p' => $r, 's' => $s === false ? 0 : $s, 'm' => (int) @filemtime($a)];
    if (preg_match('/\.(m?js|css)$/i', $f) && $s !== false && $s <= 4 * 1024 * 1024) $e['h'] = substr((string) @sha1_file($a), 0, 16);
    $files[] = $e;
  }
}
// a folder is listed only when it holds pages, scripts or styles somewhere inside
foreach ($files as $e) { $d = $e['p']; while (($i = strrpos($d, '/')) !== false) { $d = substr($d, 0, $i); if (isset($seen[$d])) break; $seen[$d] = true; } }
$dirs = array_keys($seen); sort($dirs);

// launcher.json (the Craft launcher's card for a folder): its name, icon, group and start page
$launch = [];
foreach (array_merge([''], $dirs) as $d) {
  $j = $base . ($d === '' ? '' : "/$d") . '/launcher.json';
  if (!is_file($j)) continue;
  $c = json_decode((string) @file_get_contents($j), true); if (!is_array($c)) continue;
  $launch[$d] = array_intersect_key($c, array_flip(['name', 'icon', 'about', 'group', 'order', 'entry', 'status', 'hidden']));
}
echo json_encode(['path' => $path . (substr($path, -1) === '/' ? '' : '/'), 'dirs' => $dirs, 'files' => $files, 'launcher' => (object) $launch, 'cut' => array_values(array_unique($cut))],
  JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
