# Full-site upload to Adaptive Web Hosting subdomain
# Fill in the three variables below, then run:  powershell -ExecutionPolicy Bypass -File upload_adaptive.ps1
$FtpHost = 'ftp://YOUR-HOST.example/'   # e.g. ftp://ftp.yoursub.adaptive.com.pk/ or ftp://ftpupload... 
$FtpUser = 'YOUR_USERNAME'
$FtpPass = 'YOUR_PASSWORD'
$RemoteDir = 'public_html/'             # public_html / htdocs / www — change to your subdomain's web root

$LocalRoot = 'D:\school hrm\hrm-system'

$FileExts = @('.html', '.htm', '.css', '.js', '.php', '.txt', '.md', '.sql', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.json')
$SkipDirs = @('backup_2026-06-23.zip', 'backup_2026-06-24_00-06-02.zip')  # none needed; zips are skipped by ext filter anyway

function Ensure-RemoteDir($dir) {
    $uri = New-Object System.Uri($dir)
    try {
        $req = [System.Net.FtpWebRequest]::Create($uri)
        $req.Method = [System.Net.WebRequestMethods+Ftp]::MakeDirectory
        $req.Credentials = New-Object System.Net.NetworkCredential($FtpUser, $FtpPass)
        $req.GetResponse().Close()
    } catch {
        # directory already exists or cannot create - ignore
    }
}

function Upload-File($local, $remoteUri) {
    try {
        $req = [System.Net.FtpWebRequest]::Create($remoteUri)
        $req.Method = [System.Net.WebRequestMethods+Ftp]::UploadFile
        $req.UseBinary = $true
        $req.KeepAlive = $false
        $req.Credentials = New-Object System.Net.NetworkCredential($FtpUser, $FtpPass)
        $content = [System.IO.File]::ReadAllBytes($local)
        $req.ContentLength = $content.Length
        $stream = $req.GetRequestStream()
        $stream.Write($content, 0, $content.Length)
        $stream.Close()
        $resp = $req.GetResponse()
        $resp.Close()
        return $true
    } catch {
        Write-Host "  FAIL: $remoteUri - $($_.Exception.Message)"
        return $false
    }
}

$all = Get-ChildItem -LiteralPath $LocalRoot -Recurse -File | Where-Object {
    $_.Extension -in $FileExts -and $_.FullName -notmatch '\\php\\setup_' -and $_.FullName -notmatch '\\test\.php$'
}

$ok = 0; $fail = 0
foreach ($f in $all) {
    $rel = $f.FullName.Substring($LocalRoot.Length).TrimStart('\').Replace('\', '/')
    $remotePath = $FtpHost + $RemoteDir + $rel
    $remoteDir  = ($remotePath.Substring(0, $remotePath.LastIndexOf('/'))) + '/'

    # ensure remote directories exist
    $parts = $RemoteDir.Split('/') + ($rel.Split('/') | Select-Object -SkipLast 1)
    $cur = $FtpHost
    foreach ($p in $parts) {
        if (-not $p) { continue }
        $cur = $cur.TrimEnd('/') + '/' + $p
        Ensure-RemoteDir $cur
    }

    Write-Host "Uploading $rel ..."
    if (Upload-File $f.FullName $remotePath) { $ok++ } else { $fail++ }
}

Write-Host ""
Write-Host "DONE. Uploaded: $ok   Failed: $fail"
