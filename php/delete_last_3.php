<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

$stmt = $pdo->query("SELECT id, student_type, month_year, amount, status FROM fee_transactions WHERE institute_id = $tid ORDER BY id DESC LIMIT 3");
$toDelete = $stmt->fetchAll();

$ids = [];
foreach ($toDelete as $r) { $ids[] = $r['id']; }

$msg = '';
if (count($ids)) {
    $pdo->exec("DELETE FROM fee_transactions WHERE id IN (" . implode(',', $ids) . ")");
    $deletedInfo = [];
    foreach ($toDelete as $r) {
        $deletedInfo[] = "ID={$r['id']} {$r['student_type']} {$r['month_year']} Rs{$r['amount']} ({$r['status']})";
    }
    $msg = "Deleted " . count($ids) . " transaction(s):<br>" . implode("<br>", $deletedInfo);
} else {
    $msg = "No transactions to delete.";
}
?>
<!DOCTYPE html>
<html><head><title>Delete Result</title>
<style>body{font-family:Arial,sans-serif;padding:40px;background:#f5f5f5}.box{background:#fff;padding:24px;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.1);max-width:500px;margin:auto}.ok{color:#155724}.btn{display:inline-block;padding:8px 20px;background:#0049AF;color:#fff;text-decoration:none;border-radius:4px;margin-top:16px}</style>
</head><body>
<div class="box">
    <h2 class="ok"><?= $msg ?></h2>
    <a class="btn" href="manage_transactions.php">View All Transactions</a>
</div>
</body></html>
