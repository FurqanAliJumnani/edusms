<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();
$from = $_GET['from'] ?? null;
$to   = $_GET['to'] ?? null;

if (!$from || !$to) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'from and to params required.']);
    exit;
}

try {
    $fromDate = date('Y-m-d 00:00:00', strtotime($from));
    $toDate   = date('Y-m-d 23:59:59', strtotime($to));

    // Course fee transactions
    $stmt = $pdo->prepare("
        SELECT
            ft.id,
            s.student_name,
            'course' AS student_type,
            ft.amount,
            ft.month_year,
            ft.created_at,
            ft.recipient_name,
            s.admission_fee,
            s.admission_waiver
        FROM fee_transactions ft
        JOIN students s ON s.id = ft.student_id AND s.institute_id = ft.institute_id
        WHERE ft.student_type = 'course'
          AND ft.status = 'paid'
          AND ft.institute_id = $tid
          AND ft.created_at BETWEEN :from1 AND :to1
        UNION ALL
        SELECT
            ft.id,
            ls.student_name,
            'library' AS student_type,
            ft.amount,
            ft.month_year,
            ft.created_at,
            ft.recipient_name,
            ls.admission_fee,
            ls.admission_fee_waiver AS admission_waiver
        FROM fee_transactions ft
        JOIN library_students ls ON ls.id = ft.library_student_id AND ls.institute_id = ft.institute_id
        WHERE ft.student_type = 'library'
          AND ft.status = 'paid'
          AND ft.institute_id = $tid
          AND ft.created_at BETWEEN :from2 AND :to2
        UNION ALL
        SELECT
            ft.id,
            ds.student_name,
            'degree' AS student_type,
            ft.amount,
            ft.month_year,
            ft.created_at,
            ft.recipient_name,
            ds.admission_fee,
            ds.admission_waiver
        FROM fee_transactions ft
        JOIN degree_students ds ON ds.id = ft.degree_student_id AND ds.institute_id = ft.institute_id
        WHERE ft.student_type = 'degree'
          AND ft.status = 'paid'
          AND ft.institute_id = $tid
          AND ft.created_at BETWEEN :from3 AND :to3
        ORDER BY created_at DESC
    ");
    $stmt->execute([
        ':from1' => $fromDate,
        ':to1'   => $toDate,
        ':from2' => $fromDate,
        ':to2'   => $toDate,
        ':from3' => $fromDate,
        ':to3'   => $toDate
    ]);
    $rows = $stmt->fetchAll();

    // Split transactions that include admission fee
    $entries = [];
    $totalAmount = 0;
    $courseCount = 0;
    $libraryCount = 0;
    $degreeCount = 0;

    foreach ($rows as $r) {
        $monthlyFee = (float)$r['amount'];
        $netAdmission = 0;
        $origId = abs((int)$r['id']);
        $invNum = 'INV/EDU-' . str_pad($origId, 4, '0', STR_PAD_LEFT);

        if ($r['student_type'] === 'course' || $r['student_type'] === 'degree') {
            $netAdmission = max(0, (float)($r['admission_fee'] ?? 0) - (float)($r['admission_waiver'] ?? 0));
        } else {
            $admFee = (float)($r['admission_fee'] ?? 0);
            $admWaiver = (float)($r['admission_waiver'] ?? 0);
            $netAdmission = $admFee > 0 ? max(0, $admFee - $admWaiver) : $admWaiver;
        }

        $hasAdmission = $netAdmission > 0 && $monthlyFee >= $netAdmission;

        if ($hasAdmission) {
            // Admission fee entry
            $entries[] = [
                'id'             => $r['id'] * -1,
                'inv_number'     => $invNum,
                'student_name'   => $r['student_name'],
                'student_type'   => $r['student_type'],
                'fee_type_label' => 'Admission Fee',
                'amount'         => $netAdmission,
                'month_year'     => $r['month_year'],
                'created_at'     => $r['created_at'],
                'recipient_name' => $r['recipient_name']
            ];
            $totalAmount += $netAdmission;
            if ($r['student_type'] === 'course') $courseCount++;
            elseif ($r['student_type'] === 'degree') $degreeCount++;
            else $libraryCount++;

            // Monthly fee entry
            $monthlyAmount = $monthlyFee - $netAdmission;
            if ($monthlyAmount > 0) {
                $entries[] = [
                    'id'             => $r['id'],
                    'inv_number'     => $invNum,
                    'student_name'   => $r['student_name'],
                    'student_type'   => $r['student_type'],
                    'fee_type_label' => 'Monthly Fee',
                    'amount'         => $monthlyAmount,
                    'month_year'     => $r['month_year'],
                    'created_at'     => $r['created_at'],
                    'recipient_name' => $r['recipient_name']
                ];
                $totalAmount += $monthlyAmount;
                if ($r['student_type'] === 'course') $courseCount++;
                elseif ($r['student_type'] === 'degree') $degreeCount++;
                else $libraryCount++;
            }
        } else {
            $entries[] = [
                'id'             => $r['id'],
                'inv_number'     => $invNum,
                'student_name'   => $r['student_name'],
                'student_type'   => $r['student_type'],
                'fee_type_label' => 'Monthly Fee',
                'amount'         => $monthlyFee,
                'month_year'     => $r['month_year'],
                'created_at'     => $r['created_at'],
                'recipient_name' => $r['recipient_name']
            ];
            $totalAmount += $monthlyFee;
            if ($r['student_type'] === 'course') $courseCount++;
            elseif ($r['student_type'] === 'degree') $degreeCount++;
            else $libraryCount++;
        }
    }

    echo json_encode([
        'success' => true,
        'entries' => $entries,
        'summary' => [
            'total_amount' => $totalAmount,
            'course_count' => $courseCount,
            'library_count' => $libraryCount,
            'degree_count' => $degreeCount
        ]
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error.']);
}
