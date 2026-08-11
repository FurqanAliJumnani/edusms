$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$resp = Invoke-WebRequest -Uri 'http://edu-hrm.gt.tc/php/migrate_degree.php' -WebSession $session -UseBasicParsing
$resp = Invoke-WebRequest -Uri 'http://edu-hrm.gt.tc/php/migrate_degree.php?i=1' -WebSession $session -UseBasicParsing
Write-Host $resp.Content
