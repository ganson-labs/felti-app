# Windows PowerShell 5.1 and PowerShell 7: irm https://felti.ganson.io/install.ps1 | iex
# If Felti is here already, there is still one Felti after this: an older one is updated, a damaged one
# is repaired, the same or a newer one is only opened. Agents and conversations stay as they are.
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

  $stranger = Words 'Smart App Control is on in this Windows. It lets in programs that Microsoft knows or that have a paid signature, and Felti has none yet. To use Felti, you would have to turn it off. It goes off for every program, your antivirus stays on. You can turn it back on later only if Windows has its recent updates; without them Windows has to be reset for that. If you decide to: Windows Security, App & browser control, Smart App Control settings. Then run this line again.' 'В этой Windows включено «Интеллектуальное управление приложениями» (Smart App Control). Оно пускает программы, которые Microsoft уже знает, и программы с платной подписью, а у Felti её пока нет. Чтобы пользоваться Felti, его придётся выключить. Выключится оно сразу для всех программ, антивирус останется. Включить его обратно получится, только если в Windows стоят недавние обновления, а без них Windows придётся сбросить. Если решишь выключить: «Безопасность Windows», «Управление приложениями и браузером», «Интеллектуальное управление приложениями». Потом запусти эту строку ещё раз.'
  $setup = $null
  $failed = $false
  # Felti is not Node inside somebody's Electron. And an agent of T3 Code may have run this line: what
  # T3 Code gives its agents is not for Felti. The terminal gets all of it back at the end.
  $theirs = @(Get-ChildItem Env: | Where-Object Name -match '^(T3CODE|T3_|ELECTRON_RUN_AS_NODE$)')
  # What is said if the next steps fail, for whatever reason.
  $problem = Words 'Could not check this computer. Nothing was changed.' 'Не удалось проверить этот компьютер. Ничего не изменилось.'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    # The computer's own, not this process's: a PowerShell made for Intel runs on ARM too.
    if ([Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE', 'Machine') -ne 'AMD64') {
      $problem = Words 'Felti needs 64-bit Windows on an Intel or AMD processor. There is none for ARM yet. Nothing was changed.' 'Для Felti нужна 64-битная Windows на процессоре Intel или AMD. Для ARM её пока нет. Ничего не изменилось.'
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
    $theirs | ForEach-Object { Remove-Item -LiteralPath "Env:$($_.Name)" }
    $felti = if ($env:FELTI_HOME) { $env:FELTI_HOME } else { Join-Path $env:USERPROFILE '.felti' }
    $state = Join-Path $felti 'userdata\server-runtime.json'
    # The version of the Felti in its place, or nothing. Windows writes 0.2.0.0.
    $installed = {
      if (Test-Path -LiteralPath $app) { (Get-Item -LiteralPath $app).VersionInfo.ProductVersion -replace '^(\d+\.\d+\.\d+)\.0$', '$1' }
    }
    # Opens Felti, or shows the open one, and waits until it answers.
    $opens = { param($seconds)
      $running = [bool](Get-Process Felti -ErrorAction SilentlyContinue | Where-Object Path -eq $app)
      $before = Get-Content -LiteralPath $state -Raw -ErrorAction SilentlyContinue
      Start-Process -FilePath $app
      foreach ($second in 1..$seconds) {
        Start-Sleep -Seconds 1
        $now = Get-Content -LiteralPath $state -Raw -ErrorAction SilentlyContinue
        if (-not $now -or ($now -eq $before -and -not $running)) { continue }
        try {
          $request = [Net.WebRequest]::Create(($now | ConvertFrom-Json).origin)
          # This computer's own Felti: never through somebody's proxy.
          $request.Proxy = $null
          $request.Timeout = 5000
          $request.GetResponse().Dispose()
          return $true
        } catch { continue }
      }
      $false
    }
    # Closing the same version would cut off whatever its agents are doing, and there is nothing to change.
    $already = {
      if ((& $installed) -eq $version -and (& $opens 60)) {
        Write-Host ((Words 'Felti {0} is already installed and open.' 'Felti {0} уже установлена и открыта.') -f $version)
        $true
      }
    }
    $problem = Words 'Could not look at the Felti on this computer. Nothing was changed.' 'Не удалось проверить Felti на этом компьютере. Ничего не изменилось.'
    $have = & $installed
    if ($have -and $have -ne $version -and -not $env:FELTI_VERSION -and [version]($have -replace '-.*') -gt [version]$version) {
      $problem = (Words 'Felti {0} on this computer is newer than {1}, the one given out here, and it did not open. Nothing was changed. Try to open it from the Start menu.' 'Felti {0} на этом компьютере новее, чем {1}, которую мы раздаём, но она не открылась. Ничего не изменилось. Попробуй открыть её из меню «Пуск».') -f $have, $version
      if (-not (& $opens 180)) { throw $problem }
      Write-Host ((Words 'Felti {0} on this computer is newer than {1}, the one given out here. It stays, and it is open.' 'Felti {0} на этом компьютере новее, чем {1}, которую мы раздаём. Она остаётся и уже открыта.') -f $have, $version)
      return
    }
    if (& $already) { return }
    if ($have -and $have -ne $version) {
      Write-Host ((Words 'Felti {0} is here already. Putting {1} in its place: your agents and conversations stay.' 'Felti {0} уже стоит. Ставим на её место {1}: агенты и разговоры останутся.') -f $have, $version)
    } elseif ($have -or (Test-Path -LiteralPath (Join-Path (Split-Path $app) 'resources'))) {
      Write-Host (Words 'The Felti on this computer is damaged. Repairing it: your agents and conversations stay.' 'Felti на этом компьютере повреждена. Чиним её: агенты и разговоры останутся.')
    }

    # At 2 Windows is still deciding, and stops nothing until it has.
    $policy = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name VerifiedAndReputablePolicyState -ErrorAction SilentlyContinue
    if ($policy.VerifiedAndReputablePolicyState -eq 1) {
      $problem = $stranger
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
    if ($have -ne $version -and (& $already)) { return }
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
    if (-not (& $opens 180)) { throw $problem }
    Write-Host (Words 'Felti is open.' 'Felti открыта.')
  } catch {
    # PowerShell keeps only the words of a refusal, in the language of the system: they are compared
    # with what Windows itself calls a virus and a program that its rules do not let in.
    $why = "$($_.Exception.Message)"
    $refused = { param($codes) $codes | Where-Object { $why.Contains((New-Object ComponentModel.Win32Exception $_).Message.Trim(' .')) } }
    if (& $refused 225, 226) {
      $problem = Words 'The antivirus stopped Felti. Felti has no paid signature yet, and an antivirus can take it for a stranger. Open Windows Security, Protection history: if Felti is named there, you can allow it and run this line again.' 'Антивирус остановил Felti. Платной подписи у неё пока нет, и антивирус может принять её за чужую. Открой «Безопасность Windows», «Журнал защиты»: если там названа Felti, её можно разрешить и запустить эту строку ещё раз.'
    } elseif (& $refused 4551, 4556, 4557, 4559, 4560) {
      $problem = $stranger
    } elseif (& $refused 1260) {
      $problem = Words 'The rules of this computer do not let Felti in. Ask whoever looks after it.' 'Правила этого компьютера не пускают Felti. Спроси того, кто за ним следит.'
    }
    Write-Host $problem
    $failed = $true
  } finally {
    $theirs | ForEach-Object { Set-Item -LiteralPath "Env:$($_.Name)" -Value $_.Value }
    if ($setup) { Remove-Item -LiteralPath $setup -Force -ErrorAction SilentlyContinue }
  }
  # An agent reads the outcome from the command's error. A person has read the sentence above, and
  # their terminal stays as it is.
  if ($failed -and [Console]::IsOutputRedirected) { throw 'Felti was not installed.' }
}
