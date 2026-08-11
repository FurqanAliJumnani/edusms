<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();
$facultyId = (int)($_GET['faculty_id'] ?? 0);
$type = $_GET['type'] ?? '';
$types = ['offer', 'joining', 'explanation', 'suspension', 'experience'];

if (!$facultyId || !in_array($type, $types)) {
    header('Content-Type: text/plain');
    echo 'Invalid request.';
    exit;
}

$stmt = $pdo->prepare("SELECT * FROM faculty WHERE id = ? AND institute_id = $tid");
$stmt->execute([$facultyId]);
$f = $stmt->fetch();
if (!$f) {
    header('Content-Type: text/plain');
    echo 'Faculty not found.';
    exit;
}

$INSTITUTE  = 'EduTech Solutions';
$ADDRESS    = 'Qasimabad, Hyderabad, Pakistan';
$TAGLINE    = 'Office / Faculty Letters';

// Brand colours (from the EduTech logo).
$BLUE = '#0848A8';
$BLUE_DARK = '#063A8C';
$GOLD = '#F8D858';
$INK = '#222222';
$GRAY = '#666666';

$name        = asciiClean($f['full_name']);
$designation = asciiClean($f['designation'] ?: 'Employee');
$salary      = number_format((float)$f['salary'], 0);
$joinDate    = (!empty($f['join_date']) && $f['join_date'] !== '0000-00-00')
    ? date('F j, Y', strtotime($f['join_date'])) : 'To be confirmed';
$today       = date('F j, Y');
$exp         = asciiClean($f['experience'] ?: '');

switch ($type) {
    case 'offer':
        $file = 'Offer_Letter.pdf';
        $subject = 'Offer of Employment';
        $body = array(
            "Dear $name,",
            "We are pleased to offer you the position of $designation at $INSTITUTE. Your appointment will be subject to the terms and conditions of our employment policy and the satisfactory verification of your documents.",
            "Your expected date of joining is $joinDate. Your initial monthly salary will be Rs. $salary. You will be responsible for the duties assigned to you by the management, including any office work allocated to you from time to time.",
            "Please confirm your acceptance of this offer in writing within seven (7) days of the date of this letter. We look forward to welcoming you to our team."
        );
        break;

    case 'joining':
        $file = 'Joining_Letter.pdf';
        $subject = 'Confirmation of Joining';
        $body = array(
            "Dear $name,",
            "This is to confirm that you have joined $INSTITUTE as $designation with effect from $joinDate. Your monthly salary is Rs. $salary and your duties include teaching, departmental responsibilities and the office work assigned to you by the management.",
            "Please report to the office administration on your first working day along with your academic and personal documents for record purposes.",
            "We wish you a successful and productive tenure with us."
        );
        break;

    case 'explanation':
        $file = 'Explanation_Letter.pdf';
        $subject = 'Notice to Explain';
        $body = array(
            "Dear $name,",
            "Reference is made to your conduct and performance in the discharge of your duties as $designation at $INSTITUTE. It has come to the attention of the management that certain lapses have occurred in your assigned duties which require clarification.",
            "You are hereby called upon to submit a written explanation within seven (7) days of the receipt of this letter as to why disciplinary action should not be taken against you in respect of the said matter.",
            "Your written explanation should be addressed to the undersigned. Your reply will be taken into consideration before any further action is taken."
        );
        break;

    case 'suspension':
        $file = 'Suspension_Letter.pdf';
        $subject = 'Suspension from Duties';
        $body = array(
            "Dear $name,",
            "You are hereby suspended from your duties as $designation at $INSTITUTE with immediate effect, pending an inquiry into the matter reported against you.",
            "During the period of suspension you shall not enter the premises of $INSTITUTE or perform any official duties, unless specifically called upon by the administration.",
            "You are required to cooperate fully with the inquiry. This letter shall not be construed as a termination of your employment."
        );
        break;

    default: // experience
        $file = 'Experience_Letter.pdf';
        $subject = 'Experience Certificate';
        $expLine = !empty($exp)
            ? "During their tenure they gained $exp of valuable professional experience and proved themselves to be a reliable and dedicated member of our team."
            : "During their tenure they proved themselves to be a reliable and dedicated member of our team.";
        $body = array(
            "To Whom It May Concern,",
            "This is to certify that $name served as $designation at $INSTITUTE with effect from $joinDate and discharged their duties diligently and to the best of their abilities.",
            $expLine,
            "We extend our best wishes to $name for every success in their future career."
        );
        break;
}

function asciiClean($s) {
    $s = @iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', (string)$s);
    if ($s === false) $s = preg_replace('/[^\x20-\x7E]/', '', (string)$s);
    return trim($s);
}

function helvW($ch) {
    static $w = array(
        32=>250,33=>333,34=>408,35=>500,36=>500,37=>833,38=>778,39=>180,40=>333,41=>333,
        42=>500,43=>564,44=>250,45=>333,46=>250,47=>278,48=>500,49=>500,50=>500,51=>500,
        52=>500,53=>500,54=>500,55=>500,56=>500,57=>500,58=>278,59=>278,60=>564,61=>564,
        62=>564,63=>444,64=>921,65=>722,66=>667,67=>667,68=>722,69=>611,70=>556,71=>722,
        72=>722,73=>333,74=>389,75=>722,76=>611,77=>889,78=>722,79=>722,80=>556,81=>722,
        82=>667,83=>556,84=>611,85=>722,86=>722,87=>944,88=>722,89=>722,90=>611,91=>333,
        92=>278,93=>333,94=>469,95=>556,96=>333,97=>500,98=>500,99=>444,100=>500,101=>444,
        102=>333,103=>500,104=>500,105=>278,106=>278,107=>500,108=>278,109=>778,110=>500,
        111=>500,112=>500,113=>500,114=>333,115=>389,116=>278,117=>500,118=>500,119=>722,
        120=>500,121=>500,122=>444,123=>480,124=>200,125=>480,126=>541
    );
    $o = ord($ch);
    return isset($w[$o]) ? $w[$o] : 600;
}

function textWidth($s, $size) {
    $len = 0;
    for ($i = 0, $n = strlen($s); $i < $n; $i++) $len += helvW($s[$i]);
    return $len * $size / 1000;
}

function escPdf($s) {
    $s = str_replace('\\', '\\\\', $s);
    $s = str_replace('(', '\\(', $s);
    $s = str_replace(')', '\\)', $s);
    return $s;
}

function rgbOf($hex) {
    $hex = ltrim($hex, '#');
    $r = hexdec(substr($hex, 0, 2)) / 255;
    $g = hexdec(substr($hex, 2, 2)) / 255;
    $b = hexdec(substr($hex, 4, 2)) / 255;
    return sprintf('%.4f %.4f %.4f', $r, $g, $b);
}

function jpegSize($path) {
    $data = @file_get_contents($path);
    if ($data === false) return array(300, 300);
    $i = 2;
    $n = strlen($data);
    while ($i + 9 < $n) {
        if (ord($data[$i]) !== 0xFF) { $i++; continue; }
        $marker = ord($data[$i + 1]);
        if ($marker === 0xD8) { $i++; continue; }
        if ($marker === 0xD9 || $marker === 0xDA) break;
        if ($i + 4 > $n) break;
        $len = (ord($data[$i + 2]) << 8) | ord($data[$i + 3]);
        if (($marker >= 0xC0 && $marker <= 0xC3) || ($marker >= 0xC5 && $marker <= 0xC7)
            || ($marker >= 0xC9 && $marker <= 0xCB) || ($marker >= 0xCD && $marker <= 0xCF)) {
            $h = (ord($data[$i + 5]) << 8) | ord($data[$i + 6]);
            $w = (ord($data[$i + 7]) << 8) | ord($data[$i + 8]);
            return array($w, $h);
        }
        $i += 2 + $len;
    }
    return array(300, 300);
}

// --- PDF output ---
header('Content-Type: application/pdf');
header('Content-Disposition: attachment; filename="' . $file . '"');

$PW = 595.28;
$PH = 841.89;
$ML = 50;
$MR = 50;
$avail = $PW - $ML - $MR;

// Logo
$LOGO_PATH = __DIR__ . '/../assets/logo_letter.jpg';
list($logoW, $logoH) = jpegSize($LOGO_PATH);
$logoJpeg = file_get_contents($LOGO_PATH);
$logoPts = 54;
$logoX = $ML;
$logoY = 742;
$nameX = $logoX + $logoPts + 18;
$nameY = 782;
$subY = $nameY - 20;
$barY = $nameY - 29;
$bodyTop = $logoY - 6;

$lines = array();

function fillRect(&$lines, $x, $y, $w, $h, $hex) {
    $lines[] = rgbOf($hex) . ' rg ' . sprintf('%.2f %.2f %.2f %.2f re f', $x, $y, $w, $h);
}

function addLine(&$lines, $text, $x, $y, $size, $fontNo, $hex) {
    $lines[] = 'BT ' . rgbOf($hex) . ' rg /F' . $fontNo . ' ' . $size . ' Tf ' . $x . ' ' . $y . ' Td (' . escPdf($text) . ') Tj ET';
}

// ===== LETTERHEAD =====
// Top blue band with centered tagline
fillRect($lines, 0, $PH - 30, $PW, 30, $BLUE);
$bandW = textWidth(strtoupper($INSTITUTE) . '  |  ' . $TAGLINE, 10);
addLine($lines, strtoupper($INSTITUTE) . '  |  ' . $TAGLINE, ($PW - $bandW) / 2, $PH - 16, 10, 2, $GOLD);

// Gold accent strip under the band
fillRect($lines, 0, $PH - 33, $PW, 3, $GOLD);

// Logo + name zone (on white)
$lines[] = sprintf('q %.2f 0 0 %.2f %.2f %.2f cm /Im1 Do Q', $logoPts, $logoPts * ($logoH / $logoW), $logoX, $logoY);
addLine($lines, $INSTITUTE, $nameX, $nameY, 23, 2, $BLUE);
addLine($lines, $TAGLINE . '  |  ' . $ADDRESS, $nameX, $subY, 9, 1, $GRAY);
fillRect($lines, $nameX, $barY, 70, 3, $GOLD);

// ===== BODY =====
$top = $bodyTop;

// Subject
addLine($lines, $subject, $ML, $top, 13, 2, $BLUE);
fillRect($lines, $ML, $top - 5, 160, 2, $GOLD);
$top -= 22;

// Date / To block
addLine($lines, 'Date: ' . $today, $ML, $top, 11, 1, $INK);
$top -= 18;
addLine($lines, 'To:', $ML, $top, 11, 1, $INK);
$top -= 15;
addLine($lines, $name, $ML, $top, 11, 2, $INK);
$top -= 15;
if (!empty($f['designation'])) { addLine($lines, asciiClean($f['designation']), $ML, $top, 11, 1, $INK); $top -= 15; }
if (!empty($f['address'])) { addLine($lines, asciiClean($f['address']), $ML, $top, 11, 1, $INK); $top -= 15; }
$top -= 10;

// Body paragraphs (word wrap)
foreach ($body as $para) {
    $words = explode(' ', $para);
    $cur = '';
    foreach ($words as $w) {
        $test = $cur === '' ? $w : $cur . ' ' . $w;
        if (textWidth($test, 11) > $avail) {
            if ($cur !== '') { addLine($lines, $cur, $ML, $top, 11, 1, $INK); $top -= 16; }
            $cur = $w;
        } else {
            $cur = $test;
        }
    }
    if ($cur !== '') { addLine($lines, $cur, $ML, $top, 11, 1, $INK); $top -= 16; }
    $top -= 8;
}

// Signature
$top -= 14;
addLine($lines, 'Yours sincerely,', $ML, $top, 11, 1, $INK);
$top -= 42;
addLine($lines, 'HR Manager', $ML, $top, 11, 2, $BLUE);
$top -= 15;
fillRect($lines, $ML, $top - 2, 120, 2, $GOLD);
$top -= 16;
addLine($lines, $INSTITUTE, $ML, $top, 10, 1, $GRAY);

// ===== FOOTER =====
fillRect($lines, 0, 40, $PW, 30, $BLUE);
fillRect($lines, 0, 70, $PW, 3, $GOLD);
$foot = $INSTITUTE . '  |  ' . $ADDRESS . '  |  ' . $TAGLINE;
$footW = textWidth($foot, 8);
addLine($lines, $foot, ($PW - $footW) / 2, 51, 8, 1, '#FFFFFF');

$stream = implode("\n", $lines);

// ===== PDF OBJECTS =====
$objs = array();
$objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
$objs[2] = '<< /Type /Pages /Kids [6 0 R] /Count 1 >>';
$objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
$objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
$objs[5] = '<< /Type /XObject /Subtype /Image /Width ' . $logoW . ' /Height ' . $logoH
    . ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' . strlen($logoJpeg)
    . " >>\nstream\n" . $logoJpeg . "\nendstream";
$objs[6] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' . $PW . ' ' . $PH . ']'
    . ' /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >> /Contents 7 0 R >>';
$objs[7] = '<< /Length ' . strlen($stream) . " >>\nstream\n" . $stream . "\nendstream";

$numObjs = count($objs);
$pdf = "%PDF-1.4\n";
$offsets = array();
for ($i = 1; $i <= $numObjs; $i++) {
    $offsets[$i] = strlen($pdf);
    $pdf .= "$i 0 obj\n" . $objs[$i] . "\nendobj\n";
}
$xref = strlen($pdf);
$pdf .= "xref\n0 " . ($numObjs + 1) . "\n0000000000 65535 f \n";
for ($i = 1; $i <= $numObjs; $i++) {
    $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
}
$pdf .= "trailer\n<< /Size " . ($numObjs + 1) . " /Root 1 0 R >>\nstartxref\n$xref\n%%EOF";

echo $pdf;
