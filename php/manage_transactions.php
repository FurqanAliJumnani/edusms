<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Delete by specific ID
if (isset($_GET['delete_id'])) {
    $id = (int)$_GET['delete_id'];
    $stmt = $pdo->prepare("DELETE FROM fee_transactions WHERE id = ? AND institute_id = $tid");
    $stmt->execute([$id]);
    $msg = "Deleted transaction ID $id";
}

// Delete last 3
if (isset($_GET['delete_last_3'])) {
    $stmt = $pdo->query("SELECT id FROM fee_transactions WHERE institute_id = $tid ORDER BY id DESC LIMIT 3");
    $ids = [];
    while ($row = $stmt->fetch()) $ids[] = $row['id'];
    if (count($ids)) {
        $pdo->exec("DELETE FROM fee_transactions WHERE id IN (" . implode(',', $ids) . ") AND institute_id = $tid");
        $msg = "Deleted " . count($ids) . " transactions (IDs: " . implode(', ', $ids) . ")";
    } else {
        $msg = "No transactions found.";
    }
}

$stmt = $pdo->query("SELECT id, student_type, month_year, amount, status, recipient_name, created_at FROM fee_transactions WHERE institute_id = $tid ORDER BY id DESC");
$rows = $stmt->fetchAll();
$paidCount = 0;
foreach ($rows as $r) { if ($r['status'] === 'paid') $paidCount++; }
?>
<!DOCTYPE html>
<html><head><title>Manage Fee Transactions</title>
<style>
*{box-sizing:border-box}
body{font-family:Arial,sans-serif;padding:20px;background:#f5f5f5}
h1{color:#333}
.msg{background:#d4edda;color:#155724;padding:12px 16px;border-radius:4px;margin-bottom:16px}
table{background:#fff;border-collapse:collapse;width:100%;box-shadow:0 1px 3px rgba(0,0,0,.1)}
th,td{padding:10px 14px;text-align:left;border-bottom:1px solid #eee}
th{background:#0049AF;color:#fff;font-size:13px;text-transform:uppercase}
tr:hover{background:#f0f7ff}
.badge{padding:3px 10px;border-radius:10px;font-size:12px;font-weight:bold}
.badge.paid{background:#d1fae5;color:#065f46}
.badge.unpaid{background:#fee2e2;color:#991b1b}
.btn{display:inline-block;padding:8px 16px;border-radius:4px;text-decoration:none;font-size:14px;font-weight:bold;border:none;cursor:pointer}
.btn-danger{background:#dc3545;color:#fff}
.btn-danger:hover{background:#c82333}
.btn-sm{padding:4px 10px;font-size:12px}
.stats{display:flex;gap:20px;margin-bottom:20px}
.stat-card{background:#fff;padding:16px 24px;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.1);flex:1}
.stat-card .num{font-size:28px;font-weight:bold;color:#0049AF}
.stat-card .label{font-size:13px;color:#666;margin-top:4px}
</style>
</head><body>
<h1>Fee Transactions</h1>
<?php if (isset($msg)): ?><div class="msg"><?= htmlspecialchars($msg) ?></div><?php endif; ?>
<div class="stats">
    <div class="stat-card"><div class="num"><?= count($rows) ?></div><div class="label">Total Transactions</div></div>
    <div class="stat-card"><div class="num"><?= $paidCount ?></div><div class="label">Paid</div></div>
</div>
<p>
    <a class="btn btn-danger" href="?delete_last_3=1" onclick="return confirm('Delete the last 3 entries?')">Delete Last 3 Entries</a>
</p>
<table>
<tr><th>ID</th><th>Type</th><th>Month</th><th>Amount</th><th>Status</th><th>Recipient</th><th>Created</th><th>Action</th></tr>
<?php foreach ($rows as $r): ?>
<tr>
    <td><?= $r['id'] ?></td>
    <td><?= htmlspecialchars($r['student_type']) ?></td>
    <td><?= htmlspecialchars($r['month_year']) ?></td>
    <td>Rs <?= number_format($r['amount'], 2) ?></td>
    <td><span class="badge <?= $r['status'] ?>"><?= $r['status'] ?></span></td>
    <td><?= htmlspecialchars($r['recipient_name'] ?: '-') ?></td>
    <td><?= $r['created_at'] ?></td>
    <td><a class="btn btn-danger btn-sm" href="?delete_id=<?= $r['id'] ?>" onclick="return confirm('Delete ID <?= $r['id'] ?>?')">Delete</a></td>
</tr>
<?php endforeach; ?>
</table>
<p style="margin-top:20px;color:#999;font-size:12px;"><a href="..">Back to Dashboard</a></p>
</body></html>
