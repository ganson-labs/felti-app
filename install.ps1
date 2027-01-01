# Windows PowerShell 5.1 and PowerShell 7: irm https://felti.ganson.io/install.ps1 | iex
# If Felti is here already, there is still one Felti after this: an older one is updated, a damaged one
# is repaired, the same or a newer one is only opened. Agents and conversations stay as they are.
# FELTI_VERSION=0.2.0 selects a release. FELTI_RELEASE_URL points to a test site.
# FELTI_TELL='<step>' installs nothing and tells the makers of Felti where an install stopped.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  # Where a company lets PowerShell run only its own scripts, hardly anything below works, the Russian
  # words among it.
  if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
    Write-Host 'The rules of this computer do not let PowerShell run this line. Ask whoever looks after it. Nothing was changed.'
    throw 'Felti was not installed.'
  }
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

  # What the makers of Felti are told, whole: the step, the version and the system.
  $build = [Environment]::OSVersion.Version.Build
  $system = "Windows $(if ($build -ge 22000) { 11 } else { 10 }) $build"
  $cpu = [Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE', 'Machine')
  function Send-Step([string] $what, [string] $of) {
    $app = @{ version = $of -replace '[^\w.-]'; platform = 'win32'; system = $system; arch = $cpu }
    $body = @{ id = "$([guid]::NewGuid())"; text = "The install stopped: $($what -replace '[^\w.-]')"; app = $app }
    $to = if ($env:FELTI_REPORTS_URL) { $env:FELTI_REPORTS_URL } else { 'https://felti-reports.ganson.io/report' }
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      $null = Invoke-RestMethod $to -Method Post -ContentType 'application/json' -Body ($body | ConvertTo-Json) -UseBasicParsing -TimeoutSec 20
      Write-Host (Words 'Thank you, it got there.' 'Спасибо, дошло.')
    } catch {
      Write-Host (Words 'It did not get there.' 'Не дошло.')
    }
  }
  if ($env:FELTI_TELL) {
    $what, $of = $env:FELTI_TELL -split ' ', 2
    Send-Step $what $of
    return
  }

  $stranger = Words 'Smart App Control is on in this Windows and did not let Felti in. Nothing was changed. It lets in programs that Microsoft knows or that have a paid signature, and Felti has none yet. The simple way is another computer: a Mac, Linux or a Windows without this protection. Or wait until Felti is signed. You can also turn the protection off, if you decide so yourself: it goes off for every program at once, and your antivirus stays on. With the recent updates of Windows you can turn it back on later, without them Windows has to be reset for that. It is in Windows Security, App & browser control, Smart App Control settings. Then run this line again.' 'В этой Windows включена защита «Интеллектуальное управление приложениями» (Smart App Control), и она не пустила Felti. Ничего не изменилось. Она пускает программы, которые Microsoft уже знает, и программы с платной подписью, а у Felti её пока нет. Проще всего поставить Felti на другой компьютер: Mac, Linux или Windows без этой защиты. Или подождать, пока у Felti появится подпись. Можно и выключить защиту, если ты сам так решишь: выключится она сразу для всех программ, антивирус останется. С недавними обновлениями Windows её потом можно включить обратно, а без них Windows придётся сбросить. Она здесь: «Безопасность Windows», «Управление приложениями и браузером», «Интеллектуальное управление приложениями». Потом запусти эту строку ещё раз.'
  $setup = $null
  $failed = $false
  # Felti is not Node inside somebody's Electron. And an agent of T3 Code may have run this line: what
  # T3 Code gives its agents is not for Felti. The terminal gets all of it back at the end.
  $theirs = @(Get-ChildItem Env: | Where-Object Name -match '^(T3CODE|T3_|ELECTRON_RUN_AS_NODE$)')
  # What is said if the next steps fail, for whatever reason.
  # The step is for the makers of Felti. Without a connection there is none: nothing could be sent.
  $version = $null
  $step = 'look'
  $problem = Words 'Could not check this computer. Nothing was changed.' 'Не удалось проверить этот компьютер. Ничего не изменилось.'
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    # The computer's own, not this process's: a PowerShell made for Intel runs on ARM too.
    if ([Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE', 'Machine') -ne 'AMD64') {
      $step = 'arm'
      $problem = Words 'Felti needs 64-bit Windows on an Intel or AMD processor. There is none for ARM yet. Nothing was changed.' 'Для Felti нужна 64-битная Windows на процессоре Intel или AMD. Для ARM её пока нет. Ничего не изменилось.'
      throw $problem
    }

    $base = 'https://felti.ganson.io'
    if ($env:FELTI_RELEASE_URL) { $base = $env:FELTI_RELEASE_URL.TrimEnd('/') }
    if ($env:FELTI_VERSION) { $base += "/v$env:FELTI_VERSION" }
    $step = $null
    $problem = (Words 'Could not get Felti from {0}. Check the connection and run this line again. Nothing was changed.' 'Не удалось связаться с {0}. Проверь интернет и запусти эту строку ещё раз. Ничего не изменилось.') -f $base
    $list = "$(Invoke-RestMethod "$base/SHA256SUMS" -UseBasicParsing -TimeoutSec 30)"
    if ($list -notmatch '(?m)^[a-f0-9]{64}  [a-z]+://') {
      $problem = Words 'Some other page answered instead of Felti. Perhaps this Wi-Fi wants you to sign in first: open any site in a browser, then run this line again. Nothing was changed.' 'Вместо Felti ответила чужая страница. Возможно, этот Wi-Fi просит сначала войти: открой любой сайт в браузере и запусти строку ещё раз. Ничего не изменилось.'
      throw $problem
    }
    if ($list -notmatch '(?m)^([a-f0-9]{64}) +((?:https://|http://127\.0\.0\.1:)\S+/Felti-([\d.]+)-x64\.exe)\r?$') {
      $step = 'no-file'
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
    $step = 'look-at-felti'
    $problem = Words 'Could not look at the Felti on this computer. Nothing was changed.' 'Не удалось проверить Felti на этом компьютере. Ничего не изменилось.'
    $have = & $installed
    if ($have -and $have -ne $version -and -not $env:FELTI_VERSION -and [version]($have -replace '-.*') -gt [version]$version) {
      $step = 'newer-not-open'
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
      $step = 'smart-app-control'
      $problem = $stranger
      throw $problem
    }
    if ((New-Object IO.DriveInfo $env:LOCALAPPDATA).AvailableFreeSpace -lt 2GB) {
      $step = 'no-room'
      $problem = Words 'Felti needs 2 GB of free space on the system drive, and there is less. Nothing was changed.' 'Для Felti нужно 2 ГБ свободного места на системном диске, а там меньше. Ничего не изменилось.'
      throw $problem
    }

    $setup = Join-Path ([IO.Path]::GetTempPath()) "Felti-$([guid]::NewGuid()).exe"
    Write-Host ((Words 'Downloading Felti {0}, about 250 MB...' 'Скачиваем Felti {0}, около 250 МБ...') -f $version)
    $step = 'download'
    $problem = Words 'The download stopped. Nothing was changed. Run this line again.' 'Загрузка прервалась. Ничего не изменилось. Запусти эту строку ещё раз.'
    Save-File $url $setup
    $file = [IO.File]::OpenRead($setup)
    try { $actual = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash($file)) }
    finally { $file.Dispose() }
    if ($actual.Replace('-', '') -ne $hash) {
      $step = 'checksum'
      $problem = Words 'The file did not arrive whole. Nothing was changed. Run this line again.' 'Файл пришёл повреждённым. Ничего не изменилось. Запусти эту строку ещё раз.'
      throw $problem
    }

    # Another line, or the Update button, may have been quicker than this download.
    if ($have -ne $version -and (& $already)) { return }
    Write-Host (Words 'Installing Felti...' 'Устанавливаем Felti...')
    $step = 'setup'
    $problem = Words 'Windows could not install Felti. Run this line again.' 'Windows не смогла установить Felti. Запусти эту строку ещё раз.'
    $process = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
    if ($process.ExitCode -ne 0) {
      $problem += " (Setup $($process.ExitCode))"
      $step += "-$($process.ExitCode)"
      # Setup closed the earlier one and left it in its place.
      if (Test-Path -LiteralPath $app) { Start-Process -FilePath $app }
      throw $problem
    }

    Write-Host (Words 'Opening Felti...' 'Открываем Felti...')
    $step = 'not-open'
    $problem = Words 'Felti is installed but has not opened. Open it from the Start menu.' 'Felti установлена, но не открылась. Открой её из меню «Пуск».'
    if (-not (& $opens 180)) { throw $problem }
    Write-Host (Words 'Felti is open.' 'Felti открыта.')
  } catch {
    # PowerShell keeps only the words of a refusal, in the language of the system: they are compared
    # with what Windows itself calls a virus and a program that its rules do not let in.
    $why = "$($_.Exception.Message)"
    $refused = { param($codes) $codes | Where-Object { $why.Contains((New-Object ComponentModel.Win32Exception $_).Message.Trim(' .')) } }
    if (& $refused 225, 226) {
      $step = 'antivirus'
      $problem = Words 'The antivirus stopped Felti. Felti has no paid signature yet, and an antivirus can take it for a stranger. Open Windows Security, Protection history: if Felti is named there, you can allow it and run this line again.' 'Антивирус остановил Felti. Платной подписи у неё пока нет, и антивирус может принять её за чужую. Открой «Безопасность Windows», «Журнал защиты»: если там названа Felti, её можно разрешить и запустить эту строку ещё раз.'
    } elseif (& $refused 4551, 4556, 4557, 4559, 4560) {
      $step = 'smart-app-control'
      $problem = $stranger
    } elseif (& $refused 1260) {
      $step = 'rules'
      $problem = Words 'The rules of this computer do not let Felti in. Ask whoever looks after it.' 'Правила этого компьютера не пускают Felti. Спроси того, кто за ним следит.'
    } elseif ($step -and $why -ne $problem) {
      # Not one of ours. Its words may name somebody's folders, so the makers get its number, and for a
      # download what was wrong with the connection.
      $fault = $_.Exception
      while ($fault.InnerException -and $fault -isnot [Net.WebException]) { $fault = $fault.InnerException }
      $step += if ($fault -is [Net.WebException]) { "-$($fault.Status)" } else { '-{0:x8}' -f $fault.HResult }
    }
    Write-Host $problem
    $failed = $true
  } finally {
    $theirs | ForEach-Object { Set-Item -LiteralPath "Env:$($_.Name)" -Value $_.Value }
    if ($setup) { Remove-Item -LiteralPath $setup -Force -ErrorAction SilentlyContinue }
  }
  # Nothing is sent without the person's yes. An agent that ran the line cannot give it: it gets words
  # to ask its person with, and is not left with a question that waits for ever.
  if ($failed -and $step) {
    $all = (@($step, $(if ($version) { "Felti $version" }), $system, $cpu) | Where-Object { $_ }) -join ', '
    $agent = Get-ChildItem Env: | Where-Object Name -match '^(AI_AGENT|CLAUDECODE|CODEX_.*|CURSOR_AGENT|GEMINI_CLI|OPENCODE|T3CODE_.*)$'
    Write-Host ''
    if ($agent -or [Console]::IsOutputRedirected -or [Console]::IsInputRedirected) {
      Write-Host ((Words 'The makers of Felti do not know about this. With the person''s yes, this line tells them where it stopped, and only this is sent: {0}.' 'Разработчик Felti об этом не узнает. Если человек согласен, эта строка сообщит, на чём остановилось. Уйдёт только это: {0}.') -f $all)
      Write-Host "  `$env:FELTI_TELL='$("$step $version".Trim())'; irm https://felti.ganson.io/install.ps1 | iex; `$env:FELTI_TELL=''"
    } else {
      Write-Host ((Words 'Tell the makers of Felti where it stopped? Only this will be sent: {0}.' 'Сообщить разработчику, на чём остановилось? Уйдёт только это: {0}.') -f $all)
      # Without a person there is no answer, and that is a no. \u0434 is the first letter of a Russian yes.
      $answer = try { Read-Host (Words 'Type yes, or press Enter to send nothing' 'Напиши «да» или нажми Enter, чтобы ничего не отправлять') } catch { '' }
      if ($answer -match '^\s*(y|\u0434)') { Send-Step $step $version }
    }
  }
  # An agent reads the outcome from the command's error. A person has read the sentence above, and
  # their terminal stays as it is.
  if ($failed -and [Console]::IsOutputRedirected) { throw 'Felti was not installed.' }
}
