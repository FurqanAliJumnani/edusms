<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-delete last 3 entries on access
$stmt = $pdo->query("SELECT id, student_type, month_year, amount, status FROM fee_transactions WHERE institute_id = $tid ORDER BY id DESC LIMIT 3");
$toDelete = $stmt->fetchAll();
$ids = [];
foreach ($toDelete as $r) { $ids[] = $r['id']; }

$deleted = [];
if (count($ids)) {
    $pdo->exec("DELETE FROM fee_transactions WHERE id IN (" . implode(',', $ids) . ")");
    foreach ($toDelete as $r) {
        $deleted[] = "ID {$r['id']}: {$r['student_type']} - {$r['month_year']} - Rs{$r['amount']} ({$r['status']})";
    }
}

// Get updated counts
$total = $pdo->query("SELECT COUNT(*) FROM fee_transactions WHERE institute_id = $tid")->fetchColumn();
$paid = $pdo->query("SELECT COUNT(*) FROM fee_transactions WHERE status='paid' AND institute_id = $tid")->fetchColumn();
?>
<!DOCTYPE html>
<html><head><title>Fee Fix Complete</title>
<style>
body{font-family:Arial,sans-serif;padding:40px;background:#f5f5f5;text-align:center}
.box{background:#fff;padding:30px;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1);max-width:500px;margin:auto}
h2{color:#155724}
.ok{color:#155724}
.info{color:#666;margin:16px 0}
.btn{display:inline-block;padding:10px 24px;background:#0049AF;color:#fff;text-decoration:none;border-radius:4px;margin-top:16px;font-weight:bold}
</style>
</head><body>
<div class="box">
    <h2>Done!</h2>
    <?php if (count($deleted)): ?>
        <p class="ok">Deleted <?= count($deleted) ?> entries:</p>
        <ul style="text-align:left;font-size:14px;color:#555;">
            <?php foreach ($deleted as $d): ?><li><?= htmlspecialchars($d) ?></li><?php endforeach; ?>
        </ul>
    <?php else: ?>
        <p>No entries to delete.</p>
    <?php endif; ?>
    <hr style="margin:20px 0;border:none;border-top:1px solid #eee">
    <p class="info">Updated counts:<br>
    Total transactions: <strong><?= $total ?></strong><br>
    Paid transactions: <strong><?= $paid ?></strong></p>
    <a class="btn" href="../">Go to Dashboard</a>
</div>
</body></html>
