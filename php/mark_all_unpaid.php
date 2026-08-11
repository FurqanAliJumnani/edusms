<?php
header('Content-Type: application/json');
require_once __DIR__ . '/db.php';

$tid = requireTenant();

try {
    $stmt = $pdo->prepare("UPDATE fee_transactions SET status = 'unpaid' WHERE status = 'paid' AND institute_id = $tid");
    $stmt->execute();
    $affected = $stmt->rowCount();
    echo json_encode(['success' => true, 'updated' => $affected, 'message' => "$affected fee records marked as unpaid."]);
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}