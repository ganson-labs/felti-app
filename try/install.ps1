# Windows PowerShell 5.1 and PowerShell 7: irm https://felti.ganson.io/install.ps1 | iex
# FELTI_VERSION=0.2.0 selects a release. FELTI_RELEASE_URL points to a test site.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  # Whoever reads Windows in Russian is told everything in Russian, others in English.
  function Words([string] $english, [string] $russian) {
    if ([Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName -ne 'ru') { return $english }
    # PowerShell 5.1 takes a page without a named encoding for Latin-1, this one is UTF-8.
    if ($russian -match '[\u0400-\u04ff]') { return $russian }
    [Text.Encoding]::UTF8.GetString([Text.Encoding]::GetEncoding(28591).GetBytes($russian))
  }
  # Shows how far it is to a person. An agent that reads the output gets no thousand lines.
  function Save-File([string] $from, [string] $to) {
    $request = [Net.WebRequest]::Create($from)
    $request.ReadWriteTimeout = 60000
    $response = $request.GetResponse()
    $source = $response.GetResponseStream()
    $file = [IO.File]::Create($to)
    try {
      $total = $response.ContentLength
      $done = 0L
      $last = -1
      $buffer = New-Object byte[] 1048576
      while (($count = $source.Read($buffer, 0, $buffer.Length)) -gt 0) {
        $file.Write($buffer, 0, $count)
        $done += $count
        $percent = [int][Math]::Floor($done * 100 / [Math]::Max($total, 1))
        if ($total -gt 0 -and $percent -ne $last -and -not [Console]::IsOutputRedirected) {
          Write-Host -NoNewline ("`r  {0,3}%  {1:N0} / {2:N0} MB" -f $percent, ($done / 1MB), ($total / 1MB))
          $last = $percent
        }
      }
      if ($last -ge 0) { Write-Host '' }
      if ($done -lt $total) { throw 'cut off' }
    } finally {
      $file.Dispose()
      $source.Dispose()
      $response.Dispose()
    }
  }

  $setup = $null
  $failed = $false
  $node = $env:ELECTRON_RUN_AS_NODE
  # What is said if the next steps fail, for whatever reason.
  $problem = Words 'Could not check this computer. Nothing was changed.' 'Не удалось проверить этот компьютер. Ничего не изменилось.'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    if (($env:PROCESSOR_ARCHITEW6432 + $env:PROCESSOR_ARCHITECTURE) -notmatch '^AMD64') {
      $problem = Words 'Felti needs Windows on a 64-bit Intel or AMD computer.' 'Для Felti нужна Windows на 64-битном компьютере с Intel или AMD.'
      throw $problem
    }

    $base = 'https://felti.ganson.io'
    if ($env:FELTI_RELEASE_URL) { $base = $env:FELTI_RELEASE_URL.TrimEnd('/') }
    if ($env:FELTI_VERSION) { $base += "/v$env:FELTI_VERSION" }
    $problem = (Words 'Could not get Felti from {0}. Check the connection and run this line again. Nothing was changed.' 'Не удалось связаться с {0}. Проверь интернет и запусти эту строку ещё раз. Ничего не изменилось.') -f $base
    $list = "$(Invoke-RestMethod "$base/SHA256SUMS" -UseBasicParsing -TimeoutSec 30)"
    if ($list -notmatch '(?m)^[a-f0-9]{64}  [a-z]+://') {
      $problem = Words 'Some other page answered instead of Felti. Perhaps this Wi-Fi wants you to sign in first: open any site in a browser, then run this line again. Nothing was changed.' 'Вместо Felti ответила чужая страница. Возможно, этот Wi-Fi просит сначала войти: открой любой сайт в браузере и запусти строку ещё раз. Ничего не изменилось.'
      throw $problem
    }
    if ($list -notmatch '(?m)^([a-f0-9]{64}) +((?:https://|http://127\.0\.0\.1:)\S+/Felti-([\d.]+)-x64\.exe)\r?$') {
      $problem = Words 'There is no Felti for Windows yet. Nothing was changed.' 'Для Windows Felti пока нет. Ничего не изменилось.'
      throw $problem
    }
    $hash, $url, $version = $Matches[1], $Matches[2], $Matches[3]

    $app = Join-Path $env:LOCALAPPDATA 'Programs\felti\Felti.exe'
    $env:ELECTRON_RUN_AS_NODE = $null
    # Closing the same version would cut off whatever its agents are doing. Windows writes 0.2.0.0.
    $shown = {
      if ((Get-Process Felti -ErrorAction SilentlyContinue | Where-Object Path -eq $app) -and
        (Get-Item -LiteralPath $app).VersionInfo.ProductVersion -match "^$([regex]::Escape($version))(\.0)?$") {
        Start-Process -FilePath $app
        Write-Host ((Words 'Felti {0} is already installed and open.' 'Felti {0} уже установлена и открыта.') -f $version)
        $true
      }
    }
    $problem = Words 'Could not look at the Felti on this computer. Nothing was changed.' 'Не удалось проверить Felti на этом компьютере. Ничего не изменилось.'
    if (& $shown) { return }

    $policy = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name VerifiedAndReputablePolicyState -ErrorAction SilentlyContinue
    if ($policy.VerifiedAndReputablePolicyState -eq 1) {
      $problem = Words 'Smart App Control is on in this Windows. It opens only programs with a paid signature, and Felti has none yet. Nothing was changed. You can turn it off in Windows Security, App & browser control, and run this line again. Windows may not let you turn it back on.' 'В этой Windows включён Smart App Control. Он открывает только программы с платной подписью, а у Felti её пока нет. Ничего не изменилось. Его можно выключить в «Безопасности Windows», раздел «Управление приложениями и браузером», и запустить эту строку ещё раз. Включить обратно Windows может не дать.'
      throw $problem
    }
    if ((New-Object IO.DriveInfo $env:LOCALAPPDATA).AvailableFreeSpace -lt 2GB) {
      $problem = Words 'Felti needs 2 GB of free space on the system drive, and there is less. Nothing was changed.' 'Для Felti нужно 2 ГБ свободного места на системном диске, а там меньше. Ничего не изменилось.'
      throw $problem
    }

    $setup = Join-Path ([IO.Path]::GetTempPath()) "Felti-$([guid]::NewGuid()).exe"
    Write-Host ((Words 'Downloading Felti {0}, about 250 MB...' 'Скачиваем Felti {0}, около 250 МБ...') -f $version)
    $problem = Words 'The download stopped. Nothing was changed. Run this line again.' 'Загрузка прервалась. Ничего не изменилось. Запусти эту строку ещё раз.'
    Save-File $url $setup
    $file = [IO.File]::OpenRead($setup)
    try { $actual = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($file)) }
    finally { $file.Dispose() }
    if ($actual.Replace('-', '') -ne $hash) {
      $problem = Words 'The file did not arrive whole. Nothing was changed. Run this line again.' 'Файл пришёл повреждённым. Ничего не изменилось. Запусти эту строку ещё раз.'
      throw $problem
    }

    # Another line, or the Update button, may have been quicker than this download.
    if (& $shown) { return }
    $felti = if ($env:FELTI_HOME) { $env:FELTI_HOME } else { Join-Path $env:USERPROFILE '.felti' }
    $state = Join-Path $felti 'userdata\server-runtime.json'
    $before = Get-Content -LiteralPath $state -Raw -ErrorAction SilentlyContinue
    Write-Host (Words 'Installing Felti...' 'Устанавливаем Felti...')
    $problem = Words 'Windows could not install Felti. Run this line again.' 'Windows не смогла установить Felti. Запусти эту строку ещё раз.'
    $process = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
    if ($process.ExitCode -ne 0) {
      $problem += " (Setup $($process.ExitCode))"
      # Setup closed the earlier one and left it in its place.
      if (Test-Path -LiteralPath $app) { Start-Process -FilePath $app }
      throw $problem
    }

    Write-Host (Words 'Opening Felti...' 'Открываем Felti...')
    $problem = Words 'Felti is installed but has not opened. Open it from the Start menu.' 'Felti установлена, но не открылась. Открой её из меню «Пуск».'
    Start-Process -FilePath $app
    foreach ($second in 1..180) {
      Start-Sleep -Seconds 1
      $now = Get-Content -LiteralPath $state -Raw -ErrorAction SilentlyContinue
      if (-not $now -or $now -eq $before) { continue }
      try {
        $request = [Net.WebRequest]::Create(($now | ConvertFrom-Json).origin)
        # This computer's own Felti: never through somebody's proxy.
        $request.Proxy = $null
        $request.Timeout = 5000
        $request.GetResponse().Dispose()
      } catch { continue }
      Write-Host (Words 'Felti is open.' 'Felti открыта.')
      return
    }
    throw $problem
  } catch {
    Write-Host $problem
    $failed = $true
  } finally {
    $env:ELECTRON_RUN_AS_NODE = $node
    if ($setup) { Remove-Item -LiteralPath $setup -Force -ErrorAction SilentlyContinue }
  }
  # An agent reads the outcome from the command's error. A person has read the sentence above, and
  # their terminal stays as it is.
  if ($failed -and [Console]::IsOutputRedirected) { throw 'Felti was not installed.' }
}
