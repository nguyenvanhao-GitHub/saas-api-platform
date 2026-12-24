# Windows PowerShell 5.1+ or pwsh. Local configuration only.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$target = Join-Path $root '.env.gmail.local'
$verify = Join-Path $PSScriptRoot 'verify-gmail.cjs'
$prior = @{}
if (Test-Path -LiteralPath $target) {
    foreach ($line in [IO.File]::ReadAllLines($target)) {
        if ($line -match '^(GMAIL_USER|MAIL_TOKEN_SECRET|MAIL_CONSOLE_URL)=(.*)$') { $prior[$Matches[1]] = $Matches[2] }
    }
}
$form = New-Object System.Windows.Forms.Form
$form.Text = 'SaaS Developer API - Gmail SMTP'
$form.ClientSize = [Drawing.Size]::new(486,334)
$form.Font = [Drawing.Font]::new('Segoe UI',10)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
function New-GmailControl($kind,$title,$x,$y,$w,$h) {
    $control = New-Object ('System.Windows.Forms.' + $kind)
    $control.Text = $title
    $control.Location = [Drawing.Point]::new($x,$y)
    $control.Size = [Drawing.Size]::new($w,$h)
    $form.Controls.Add($control)
    return $control
}
$null = New-GmailControl 'Label' 'Gmail sender' 24 18 430 24
$mail = New-GmailControl 'TextBox' $prior['GMAIL_USER'] 24 43 435 30
$null = New-GmailControl 'Label' 'New Google app password (16 characters)' 24 86 435 24
$pass = New-GmailControl 'TextBox' '' 24 112 435 30
$pass.UseSystemPasswordChar = $true
$null = New-GmailControl 'Label' 'Only verifies SMTP. No email will be sent. Saves to the local .env.gmail.local file for this Windows user after verification.' 24 154 435 55
$status = New-GmailControl 'Label' '' 24 213 435 50
$ok = New-GmailControl 'Button' 'Verify and save' 277 273 182 39
$cancel = New-GmailControl 'Button' 'Cancel' 155 273 112 39
$form.AcceptButton = $ok
$form.CancelButton = $cancel
$cancel.DialogResult = 'Cancel'
$ok.Add_Click({
    $user = $mail.Text.Trim().ToLowerInvariant()
    $password = $pass.Text -replace '\s',''
    if ($user -notmatch '^[a-z0-9._+-]+@gmail\.com$' -or $password -notmatch '^[A-Za-z0-9]{16}$') {
        $status.Text = 'Enter the Gmail address and a new 16-character app password.'
        return
    }
    $ok.Enabled = $false
    $status.Text = 'Checking Gmail SMTP over TLS...'
    $form.Refresh()
    try {
        $env:GMAIL_USER = $user
        $env:GMAIL_APP_PASSWORD = $password
        & node $verify
        if ($LASTEXITCODE -ne 0) {
            $status.Text = if ($LASTEXITCODE -eq 2) { 'Gmail refused the password. Use a new app password.' } else { 'SMTP unavailable. Check the network and try again.' }
            return
        }
        $secret = $prior['MAIL_TOKEN_SECRET']
        if ($secret -notmatch '^[a-f0-9]{64}$') {
            $bytes = [byte[]]::new(32)
            $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
            $secret = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
        }
        $origin = $prior['MAIL_CONSOLE_URL']
        if ($origin -notin @('http://localhost','http://localhost:4200')) { $origin = 'http://localhost:4200' }
        $contents = "MAIL_PROVIDER=gmail`nGMAIL_USER=$user`nGMAIL_APP_PASSWORD=$password`nMAIL_TOKEN_SECRET=$secret`nMAIL_CONSOLE_URL=$origin`n"
        if (!(Test-Path -LiteralPath $target)) { [IO.File]::WriteAllText($target,'') }
        $acl = [Security.AccessControl.FileSecurity]::new()
        $acl.SetAccessRuleProtection($true,$false)
        $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
        $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','Allow'))
        Set-Acl -LiteralPath $target -AclObject $acl
        [IO.File]::WriteAllText($target,$contents,[Text.UTF8Encoding]::new($false))
        $form.DialogResult = 'OK'
        $form.Close()
    } catch { $status.Text = 'Setup failed. Check local file access and Node.js.' }
    finally { $pass.Clear(); $env:GMAIL_APP_PASSWORD=$null; $password=$null; $contents=$null; $ok.Enabled=$true }
})
$form.Add_Shown({ $form.Activate(); if ($mail.Text) { $pass.Focus() } })
$result = $form.ShowDialog()
$form.Dispose()
if ($result -ne 'OK') { Write-Output 'Setup closed without saving.'; exit 1 }
Write-Output 'Gmail settings saved locally. Restart the backend.'
