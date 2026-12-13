# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

; Sadim's one-window installer and uninstaller (docs/design/REDESIGN.md, round 3).
;
; Firefox's full installer is a wizard of eight pages (welcome, options,
; folder, components, shortcuts, extensions, summary, finish) drawn by NSIS's
; Modern UI. Sadim's is one window: a page in Mozilla's WebBrowser plugin (the
; one Firefox's stub installer draws with, other-licenses/nsis), with Sadim's
; markup, styles and script beside this file. patches/0026 includes this file
; in place of the Modern UI pages of installer.nsi (SADIM_SETUP) and
; uninstaller.nsi (SADIM_HELPER), and scripts/apply.sh copies the files in.
;
; The window does no installing itself. When the user presses Install it runs
; this same setup.exe again with /S and an INI file of their choices, which is
; Mozilla's own silent install (the path the stub installer takes), and reads
; its progress from the log the silent install writes. The uninstaller does the
; same with its silent uninstall. So every file, key and shortcut comes from
; Mozilla's sections as before, and nothing here changes what is installed.
;
; The page talks to this file through two functions: get(key) returns a value
; or a string, act(command) does something and returns its result. Strings are
; the SADIM_ keys of l10n/<locale>/browser/installer/custom.properties.
;
; The page's files and the plugin are not inside setup.exe or helper.exe: they
; ship once, in the package's uninstall\sadim folder (FINAL_TARGET_FILES in
; browser/installer/windows/moz.build, patches/0026), so the download carries
; one copy instead of two. The installer reads them from the package it was
; unpacked from, the uninstaller from the installed folder, copied first to
; its temporary folder because the folder is about to go. CallInstDLL calls
; the plugin from there as WebBrowser:: would from inside the program.

; The window: Mozilla's custom dialog (nsisui.exe, the one the stub installer
; uses) has one control, 1018, that fills it and that the plugin puts the page
; in. The Modern UI is still included for Mozilla's strings, so its interface
; code goes in here, before the dialog is changed: inserted later (by
; MOZ_MUI_LANGUAGE), its "ChangeUI all" would put Mozilla's dialog back. Its
; .onGUIInit and .onUserAbort call Sadim's functions for the installer; the
; uninstaller has its own (MUI_UNINSTALLER is not defined, as it has no Modern
; UI page).
!define MUI_ICON setup.ico
!define MUI_UNICON setup.ico
!ifdef SADIM_SETUP
  !define MUI_CUSTOMFUNCTION_GUIINIT SadimGUIInit
  !define MUI_CUSTOMFUNCTION_ABORT SadimAbort
!endif
!insertmacro MUI_INSERT
ChangeUI IDD_INST "nsisui.exe"
; Mozilla's page functions stay in installer.nsi and uninstaller.nsi, unused
; (NSIS leaves them out of the program), and still name the Modern UI's text
; converter, which only its pages would add.
!ifdef SADIM_SETUP
  !insertmacro INSTALLOPTIONS_FUNCTION_WRITE_CONVERT
!else
  !insertmacro INSTALLOPTIONS_UNFUNCTION_WRITE_CONVERT
!endif
BrandingText " "

Var SadimChild      ; the silent install or uninstall's process handle, or ""
Var SadimTotalKB    ; the size of what is copied or removed, in KB
Var SadimExit       ; the silent run's exit code, or ""
!ifdef SADIM_SETUP
Var SadimLogBytes   ; the uninstall.log size the copy reaches
Var SadimStep       ; copied files counted so far in the copy table
Var SadimDoneKB     ; KB of those files
Var SadimFolder     ; the folder the user chose
Var SadimShortcuts  ; desktop, Start menu, taskbar, one digit each
!else
Var SadimDelete     ; "1" to delete the browsing data too
!endif

; Flags for the page: theme, motion, contrast. Windows' own settings, read once.
!macro SadimLook UN
  Function ${UN}SadimTheme
    ClearErrors
    ReadRegDWORD $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Themes\Personalize" "AppsUseLightTheme"
    ${If} ${Errors}
    ${OrIf} $0 != 0
      Push "light"
    ${Else}
      Push "dark"
    ${EndIf}
    ClearErrors
  FunctionEnd

  ; SPI_GETCLIENTAREAANIMATION (0x1042): off is "Show animations in Windows" off.
  Function ${UN}SadimMotion
    StrCpy $1 1
    System::Call "user32::SystemParametersInfoW(i 0x1042, i 0, *i .r1, i 0)"
    ${If} $1 == 0
      Push "reduce"
    ${Else}
      Push "full"
    ${EndIf}
  FunctionEnd

  ; SPI_GETHIGHCONTRAST (0x42): HCF_HIGHCONTRASTON is bit 1 of dwFlags.
  Function ${UN}SadimContrast
    System::Call "*(i 12, i 0, p 0) p .r1"
    System::Call "user32::SystemParametersInfoW(i 0x42, i 12, p r1, i 0)"
    System::Call "*$1(i, i .r2, p)"
    System::Free $1
    IntOp $2 $2 & 1
    Push $2
  FunctionEnd

  ; Title bar: dark when Windows is dark (DWMWA_USE_IMMERSIVE_DARK_MODE, 20),
  ; and on Windows 11 the frame tone of the window's top band
  ; (DWMWA_CAPTION_COLOR, 35, a COLORREF 0x00BBGGRR), so the title bar and the
  ; band read as one surface. Windows 10 ignores 35 and keeps its own colour.
  Function ${UN}SadimTitleBar
    Call ${UN}SadimTheme
    Pop $0
    Call ${UN}SadimContrast
    Pop $1
    ${If} $1 == 1
      Return
    ${EndIf}
    ${If} $0 == "dark"
      System::Call "dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)"
      System::Call "dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x00160D0D, i 4)"
    ${Else}
      System::Call "dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x00ECE2E3, i 4)"
    ${EndIf}
  FunctionEnd

  ; The window's own controls (Next, Cancel, Back, the line above them) are
  ; hidden: the page draws its own buttons.
  Function ${UN}SadimHideButtons
    GetDlgItem $0 $HWNDPARENT 1
    ShowWindow $0 ${SW_HIDE}
    GetDlgItem $0 $HWNDPARENT 2
    ShowWindow $0 ${SW_HIDE}
    GetDlgItem $0 $HWNDPARENT 3
    ShowWindow $0 ${SW_HIDE}
  FunctionEnd

  ; Ends the window: the plugin returns from ShowPage when the window moves to
  ; its next page, and there is none.
  Function ${UN}SadimClose
    SendMessage $HWNDPARENT 0x408 1 0
  FunctionEnd

  ; Starts $0 as a process and keeps its handle in $SadimChild; "" if it failed.
  Function ${UN}SadimRun
    System::Alloc 68
    Pop $2
    System::Call "*$2(i 68)"
    System::Alloc 16
    Pop $3
    System::Call "kernel32::CreateProcessW(p 0, w r0, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p r2, p r3) i .r4"
    ${If} $4 != 0
      System::Call "*$3(p .r5, p .r6, i, i)"
      System::Call "kernel32::CloseHandle(p r6)"
      StrCpy $SadimChild $5
    ${Else}
      StrCpy $SadimChild ""
    ${EndIf}
    System::Free $2
    System::Free $3
  FunctionEnd

  ; "running", "ok" or "failed": whether the child still runs, and how it ended.
  Function ${UN}SadimChildState
    ${If} $SadimChild == ""
      Push "failed"
      Return
    ${EndIf}
    System::Call "kernel32::WaitForSingleObject(p $SadimChild, i 0) i .r0"
    ${If} $0 == 258 ; WAIT_TIMEOUT
      Push "running"
      Return
    ${EndIf}
    System::Call "kernel32::GetExitCodeProcess(p $SadimChild, *i .r1)"
    System::Call "kernel32::CloseHandle(p $SadimChild)"
    StrCpy $SadimChild ""
    StrCpy $SadimExit $1
    ${If} $1 == 0
      Push "ok"
    ${Else}
      Push "failed"
    ${EndIf}
  FunctionEnd

  ; Whether Sadim is open from this folder: Mozilla's check, which tries to
  ; rename the program's files, so another browser's window never counts.
  Function ${UN}SadimInUse
    ${If} ${FileExists} "$INSTDIR\${FileMainEXE}"
      ${PushFilesToCheck}
      ${${UN}CheckForFilesInUse} $0
      Push $0
    ${Else}
      Push "false"
    ${EndIf}
  FunctionEnd

  ; Shows the page in folder $0 (the plugin, the page and its files).
  Function ${UN}SadimShow
    GetFunctionAddress $1 ${UN}SadimGet
    Push "get"
    Push $1
    CallInstDLL "$0\WebBrowser.dll" RegisterCustomFunction
    GetFunctionAddress $1 ${UN}SadimAct
    Push "act"
    Push $1
    CallInstDLL "$0\WebBrowser.dll" RegisterCustomFunction
    Push "$0\sadim-window.html"
    CallInstDLL "$0\WebBrowser.dll" ShowPage
  FunctionEnd

  ; Values every window asks for.
  Function ${UN}SadimCommonGet
    Pop $0
    ${Select} $0
      ${Case} "dir"
        !ifdef ${AB_CD}_rtl
          Push "rtl"
        !else
          Push "ltr"
        !endif
      ${Case} "lang"
        Push "${AB_CD}"
      ${Case} "theme"
        Call ${UN}SadimTheme
      ${Case} "motion"
        Call ${UN}SadimMotion
      ${Case} "contrast"
        Call ${UN}SadimContrast
      ${Case} "version"
        Push "${AppVersion}"
      ${Case} "brand"
        Push "$BrandShortName"
      ${Case} "s.CLOSE"
        Push "$(SADIM_CLOSE)"
      ${Case} "s.CANCEL"
        Push "$(SADIM_CANCEL)"
      ${Case} "s.TRY_AGAIN"
        Push "$(SADIM_TRY_AGAIN)"
      ${Case} "s.DETAILS"
        Push "$(SADIM_DETAILS)"
      ${Case} "s.DETAILS_CODE"
        Push "$(SADIM_DETAILS_CODE)"
      ${Case} "s.DETAILS_LOG"
        Push "$(SADIM_DETAILS_LOG)"
      ${Case} "s.PERCENT"
        Push "$(SADIM_PERCENT)"
      ${Case} "s.RUNNING_TITLE"
        Push "$(SADIM_RUNNING_TITLE)"
      ${Case} "s.RUNNING_LEAD"
        Push "$(SADIM_RUNNING_LEAD)"
      ${Case} "s.SENDS_NOTHING"
        Push "$(SADIM_SENDS_NOTHING)"
      ${Default}
        Push ""
    ${EndSelect}
  FunctionEnd
!macroend

!ifdef SADIM_SETUP
!insertmacro SadimLook ""

Page custom SadimWindow

Function SadimGUIInit
  !ifdef ${AB_CD}_rtl
    ${MakeWindowRTL} $HWNDPARENT
  !endif
  Call SadimTitleBar
FunctionEnd

; Closing the window while the silent install runs would leave it half seen;
; the window stays until it ends (it takes under a minute). Before and after,
; closing just ends the installer, which has changed nothing yet.
Function SadimAbort
  ${If} $SadimChild != ""
    Abort
  ${EndIf}
FunctionEnd

Function SadimWindow
  Call SadimHideButtons
  StrCpy $SadimFolder $INSTDIR
  StrCpy $SadimShortcuts "111"
  StrCpy $SadimChild ""
  StrCpy $SadimExit ""
  InitPluginsDir
  StrCpy $0 "$EXEDIR\core\uninstall\sadim"
  ${If} ${FileExists} "$0\WebBrowser.dll"
    Call SadimShow
  ${Else}
    ; Only a setup.exe taken out of its package gets here; it has nothing to
    ; install.
    MessageBox MB_OK|MB_ICONSTOP "$(SADIM_FAILED_LEAD)"
    Call SadimClose
  ${EndIf}
FunctionEnd

Function SadimGet
  Exch $0
  ${Select} $0
    ${Case} "mode"
      Push "install"
    ${Case} "folder"
      Push "$SadimFolder"
    ${Case} "fonts"
      ; IBM Plex Sans Arabic ships in the package (patches/0136); the page
      ; reads it from there, so it costs the installer nothing.
      Push "$EXEDIR\core\fonts"
    ${Case} "progress"
      Call SadimInstallProgress
    ${Case} "launched"
      FindWindow $1 "${MainWindowClass}"
      ${If} $1 <> 0
        Push "1"
      ${Else}
        Push "0"
      ${EndIf}
    ${Case} "s.PRIVACY"
      Push "$(SADIM_PRIVACY)"
    ${Case} "s.READY_TITLE"
      Push "$(SADIM_READY_TITLE)"
    ${Case} "s.READY_LEAD"
      Push "$(SADIM_READY_LEAD)"
    ${Case} "s.ROW_USER"
      Push "$(SADIM_ROW_USER)"
    ${Case} "s.FOLDER"
      Push "$(SADIM_FOLDER)"
    ${Case} "s.SHORTCUTS"
      Push "$(SADIM_SHORTCUTS)"
    ${Case} "s.SHORTCUTS_NONE"
      Push "$(SADIM_SHORTCUTS_NONE)"
    ${Case} "s.LIST_SEP"
      Push "$(SADIM_LIST_SEP)"
    ${Case} "s.SC_DESKTOP"
      Push "$(SADIM_SC_DESKTOP)"
    ${Case} "s.SC_STARTMENU"
      Push "$(SADIM_SC_STARTMENU)"
    ${Case} "s.SC_TASKBAR"
      Push "$(SADIM_SC_TASKBAR)"
    ${Case} "s.OPTIONS"
      Push "$(SADIM_OPTIONS)"
    ${Case} "s.INSTALL"
      Push "$(SADIM_INSTALL)"
    ${Case} "s.BACK"
      Push "$(SADIM_BACK)"
    ${Case} "s.CHANGE"
      Push "$(SADIM_CHANGE)"
    ${Case} "s.DEFAULT"
      Push "$(SADIM_DEFAULT)"
    ${Case} "s.DEFAULT_NOTE"
      Push "$(SADIM_DEFAULT_NOTE)"
    ${Case} "s.LAUNCH"
      Push "$(SADIM_LAUNCH)"
    ${Case} "s.INSTALLING_TITLE"
      Push "$(SADIM_INSTALLING_TITLE)"
    ${Case} "s.STEP_COPY"
      Push "$(SADIM_STEP_COPY)"
    ${Case} "s.STEP_REGISTER"
      Push "$(SADIM_STEP_REGISTER)"
    ${Case} "s.STEP_SHORTCUTS"
      Push "$(SADIM_STEP_SHORTCUTS)"
    ${Case} "s.DONE_TITLE"
      Push "$(SADIM_DONE_TITLE)"
    ${Case} "s.DONE_OPENING"
      Push "$(SADIM_DONE_OPENING)"
    ${Case} "s.DONE_LEAD_MENU"
      Push "$(SADIM_DONE_LEAD_MENU)"
    ${Case} "s.DONE_LEAD_FOLDER"
      Push "$(SADIM_DONE_LEAD_FOLDER)"
    ${Case} "s.OPEN"
      Push "$(SADIM_OPEN)"
    ${Case} "s.SPACE_TITLE"
      Push "$(SADIM_SPACE_TITLE)"
    ${Case} "s.SPACE_LEAD"
      Push "$(SADIM_SPACE_LEAD)"
    ${Case} "s.MB"
      Push "$(SADIM_MB)"
    ${Case} "s.FOLDER_TITLE"
      Push "$(SADIM_FOLDER_TITLE)"
    ${Case} "s.FOLDER_LEAD"
      Push "$(SADIM_FOLDER_LEAD)"
    ${Case} "s.FAILED_TITLE"
      Push "$(SADIM_FAILED_TITLE)"
    ${Case} "s.FAILED_LEAD"
      Push "$(SADIM_FAILED_LEAD)"
    ${Default}
      Push $0
      Call SadimCommonGet
  ${EndSelect}
  Exch
  Pop $0
FunctionEnd

; Commands: "folder:<path>", "shortcuts:<ddd>", "browse", "install",
; "launch:<default 0 or 1>", "settings", "privacy", "quit".
Function SadimAct
  Exch $0
  StrCpy $1 $0 7
  StrCpy $2 $0 10
  ${If} $1 == "folder:"
    StrCpy $SadimFolder $0 "" 7
    Push "ok"
  ${ElseIf} $2 == "shortcuts:"
    StrCpy $SadimShortcuts $0 3 10
    Push "ok"
  ${ElseIf} $0 == "browse"
    nsDialogs::SelectFolderDialog "$(SADIM_FOLDER_PICK)" "$SadimFolder"
    Pop $1
    ${If} $1 == "error"
    ${OrIf} $1 == ""
      Push ""
    ${Else}
      ; A folder the user picks gets Sadim's own folder inside it, as the
      ; default does, unless they picked an existing Sadim folder.
      ${If} ${FileExists} "$1\${FileMainEXE}"
        Push "$1"
      ${Else}
        ${GetFileName} "$1" $2
        ${If} $2 == "${BrandFullNameInternal}"
          Push "$1"
        ${Else}
          Push "$1\${BrandFullNameInternal}"
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${ElseIf} $0 == "install"
    Call SadimInstallStart
  ${ElseIf} $1 == "launch:"
    StrCpy $2 $0 1 7
    SetOutPath "$INSTDIR"
    ${If} $2 == "1"
      ; BrowserContentHandler.sys.mjs: -setDefaultBrowser asks Windows to make
      ; Sadim the default on its first start.
      Exec '"$INSTDIR\${FileMainEXE}" -first-startup -setDefaultBrowser'
    ${Else}
      Exec '"$INSTDIR\${FileMainEXE}" -first-startup'
    ${EndIf}
    Push "ok"
  ${ElseIf} $0 == "settings"
    ; Windows 10 and 11 let only the user change the default browser; this
    ; opens the page where they do.
    ExecShell "open" "ms-settings:defaultapps"
    Push "ok"
  ${ElseIf} $0 == "privacy"
    ; The privacy policy on Sadim's website (site/lib/pages.mjs privacyPage),
    ; in the installer's language, in the default browser. The page's link on
    ; the first screen is the only thing that opens it. When Windows cannot
    ; open it (no browser for https), a message gives the address instead.
    ${If} "${AB_CD}" == "ar"
      StrCpy $1 "https://sadimbrowser.sqr.workers.dev/ar/privacy/"
    ${Else}
      StrCpy $1 "https://sadimbrowser.sqr.workers.dev/en/privacy/"
    ${EndIf}
    ClearErrors
    ExecShell "open" "$1"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(SADIM_PRIVACY_FAILED)$\r$\n$\r$\n$1"
      Push ""
    ${Else}
      Push "ok"
    ${EndIf}
  ${ElseIf} $0 == "quit"
    Call SadimClose
    Push "ok"
  ${Else}
    Push ""
  ${EndIf}
  Exch
  Pop $0
FunctionEnd

; Checks the folder, then starts the silent install. Returns "started",
; "running" (Sadim is open from that folder), "folder" (cannot write there),
; "space|<needed MB>|<free MB>" or "failed".
Function SadimInstallStart
  StrCpy $INSTDIR $SadimFolder

  Call SadimInUse
  Pop $0
  ${If} $0 == "true"
    Push "running"
    Return
  ${EndIf}

  ${CanWriteToInstallDir} $0
  ${If} $0 == "false"
    Push "folder"
    Return
  ${EndIf}

  ; Space: the package's size, against what the folder's drive has free.
  ${GetSize} "$EXEDIR\core\" "/S=0K" $SadimTotalKB $1 $2
  IntOp $3 $SadimTotalKB / 1024
  IntOp $3 $3 + 1
  ${GetRoot} "$INSTDIR" $1
  ${DriveSpace} "$1\" "/D=F /S=M" $4
  ${If} $4 != ""
  ${AndIf} $4 < $3
    Push "space|$3|$4"
    Return
  ${EndIf}

  ; The copy's progress: Mozilla's CopyFilesFromDir writes one line,
  ; "File: \<path>", to uninstall\uninstall.log for each file it copies, in
  ; the order Locate finds them. The same walk here records, for each file, the
  ; log's size once that line is written and the KB copied by then.
  Delete "$PLUGINSDIR\sadim-copy.ini"
  StrCpy $SadimLogBytes 0
  StrCpy $SadimDoneKB 0
  StrCpy $SadimStep 0
  StrLen $R0 "$EXEDIR\core"
  ${Locate} "$EXEDIR\core" "/L=F /S=0K" SadimCountFile
  StrCpy $SadimTotalKB $SadimDoneKB
  StrCpy $SadimStep 0
  StrCpy $SadimDoneKB 0

  ; The user's choices, as the INI file Mozilla's silent install reads
  ; (InstallOnInitCommon in common.nsh). The maintenance service and the
  ; default browser agent are off in Sadim's build already.
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "InstallDirectoryPath" "$INSTDIR"
  StrCpy $1 $SadimShortcuts 1 0
  StrCpy $2 $SadimShortcuts 1 1
  StrCpy $3 $SadimShortcuts 1 2
  ; InstallOnInitCommon reads only "true" and "false"; anything else is its default, on.
  ${If} $1 == "1"
    StrCpy $1 "true"
  ${Else}
    StrCpy $1 "false"
  ${EndIf}
  ${If} $2 == "1"
    StrCpy $2 "true"
  ${Else}
    StrCpy $2 "false"
  ${EndIf}
  ${If} $3 == "1"
    StrCpy $3 "true"
  ${Else}
    StrCpy $3 "false"
  ${EndIf}
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "DesktopShortcut" "$1"
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "StartMenuShortcuts" "$2"
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "TaskbarShortcut" "$3"
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "MaintenanceService" "false"
  WriteINIStr "$PLUGINSDIR\sadim.ini" "Install" "OptionalExtensions" "false"

  ; Lets the progress start from nothing when Sadim is installed again over
  ; itself: the silent install deletes the old log first.
  Delete "$INSTDIR\uninstall\uninstall.log"
  StrCpy $0 '"$EXEPATH" /S /INI=$PLUGINSDIR\sadim.ini'
  Call SadimRun
  ${If} $SadimChild == ""
    StrCpy $SadimExit "-1"
    Push "failed"
  ${Else}
    Push "started"
  ${EndIf}
FunctionEnd

; Locate callback: $R9 is the file's path, $R6 its size in KB.
Function SadimCountFile
  StrLen $R1 $R9
  IntOp $R1 $R1 - $R0
  ; "File: " (6) + "\<path>" + CR LF (2)
  IntOp $SadimLogBytes $SadimLogBytes + $R1
  IntOp $SadimLogBytes $SadimLogBytes + 8
  IntOp $SadimDoneKB $SadimDoneKB + $R6
  IntOp $SadimStep $SadimStep + 1
  WriteINIStr "$PLUGINSDIR\sadim-copy.ini" "log" "$SadimStep" "$SadimLogBytes"
  WriteINIStr "$PLUGINSDIR\sadim-copy.ini" "kb" "$SadimStep" "$SadimDoneKB"
  Push 0
FunctionEnd

; "<phase>|<percent>|<exit code>": phase is copy, register, shortcuts, done or
; failed. The copy is 0 to 88%, Windows registration to 96%, shortcuts to 100%.
Function SadimInstallProgress
  Call SadimChildState
  Pop $0
  ${If} $0 == "ok"
    ${If} ${FileExists} "$INSTDIR\${FileMainEXE}"
      Push "done|100|0"
    ${Else}
      ; Ended without an error code but without the program: no code to show.
      Push "failed|0|"
    ${EndIf}
    Return
  ${ElseIf} $0 == "failed"
    Push "failed|0|$SadimExit"
    Return
  ${EndIf}

  ; The log's size, read without opening it for reading: the silent install
  ; holds it open for writing.
  StrCpy $1 0
  System::Call "kernel32::CreateFileW(w '$INSTDIR\uninstall\uninstall.log', i 0x80, i 7, p 0, i 3, i 0, p 0) p .r2"
  ${If} $2 != -1
    System::Call "kernel32::GetFileSize(p r2, p 0) i .r1"
    System::Call "kernel32::CloseHandle(p r2)"
  ${EndIf}

  ; Move along the copy table to the last file the log has reached.
  ${Do}
    IntOp $3 $SadimStep + 1
    ClearErrors
    ReadINIStr $4 "$PLUGINSDIR\sadim-copy.ini" "log" "$3"
    ${If} ${Errors}
    ${OrIf} $4 > $1
      ${ExitDo}
    ${EndIf}
    StrCpy $SadimStep $3
    ReadINIStr $SadimDoneKB "$PLUGINSDIR\sadim-copy.ini" "kb" "$3"
  ${Loop}
  ClearErrors

  ${If} $1 < $SadimLogBytes
    StrCpy $5 0
    ${If} $SadimTotalKB > 0
      IntOp $5 $SadimDoneKB * 88
      IntOp $5 $5 / $SadimTotalKB
    ${EndIf}
    Push "copy|$5|"
  ${ElseIf} ${FileExists} "$INSTDIR\uninstall\${SHORTCUTS_LOG}"
    Push "shortcuts|96|"
  ${Else}
    Push "register|88|"
  ${EndIf}
FunctionEnd
!endif ; SADIM_SETUP

!ifdef SADIM_HELPER
!insertmacro SadimLook "un."

UninstPage custom un.SadimWindow

Function un.onGUIInit
  !ifdef ${AB_CD}_rtl
    ${MakeWindowRTL} $HWNDPARENT
  !endif
  Call un.SadimTitleBar
FunctionEnd

Function un.onUserAbort
  ${If} $SadimChild != ""
    Abort
  ${EndIf}
FunctionEnd

Function un.SadimWindow
  Call un.SadimHideButtons
  StrCpy $SadimChild ""
  StrCpy $SadimExit ""
  ; The page, the plugin and the Arabic face, copied out of the folder that is
  ; about to go, so the window never holds a file the uninstall deletes.
  InitPluginsDir
  CreateDirectory "$PLUGINSDIR\sadim"
  CreateDirectory "$PLUGINSDIR\fonts"
  CopyFiles /SILENT "$INSTDIR\uninstall\sadim\*.*" "$PLUGINSDIR\sadim"
  CopyFiles /SILENT "$INSTDIR\fonts\IBMPlexSansArabic-*.ttf" "$PLUGINSDIR\fonts"
  StrCpy $0 "$PLUGINSDIR\sadim"
  ${If} ${FileExists} "$0\WebBrowser.dll"
    Call un.SadimShow
  ${Else}
    ; A folder without the window's files (copied by hand, or damaged): ask
    ; in a plain dialog and remove Sadim the same way, keeping the data.
    MessageBox MB_OKCANCEL|MB_ICONQUESTION "$(SADIM_UN_LEAD)" IDCANCEL +2
    ExecWait '"$EXEPATH" /S _?=$INSTDIR\uninstall'
    Call un.SadimClose
  ${EndIf}
FunctionEnd

; The browsing data's folder, as patches/0023 deletes it.
Function un.SadimDataFolder
  SetShellVarContext current
  Push "$APPDATA\${AppVendor}\${AppName}"
FunctionEnd

Function un.SadimGet
  Exch $0
  ${Select} $0
    ${Case} "mode"
      Push "uninstall"
    ${Case} "folder"
      Push "$INSTDIR"
    ${Case} "fonts"
      Push "$PLUGINSDIR\fonts"
    ${Case} "data"
      Call un.SadimDataFolder
    ${Case} "hasdata"
      ; Either folder patches/0023 deletes: the profile, or only its cache.
      Call un.SadimDataFolder
      Pop $1
      ${If} ${FileExists} "$1\*.*"
      ${OrIf} ${FileExists} "$LOCALAPPDATA\${AppVendor}\${AppName}\*.*"
        Push "1"
      ${Else}
        Push "0"
      ${EndIf}
    ${Case} "progress"
      Call un.SadimUninstallProgress
    ${Case} "s.UN_TITLE"
      Push "$(SADIM_UN_TITLE)"
    ${Case} "s.UN_REMOVED"
      Push "$(SADIM_UN_REMOVED)"
    ${Case} "s.UN_KEPT"
      Push "$(SADIM_UN_KEPT)"
    ${Case} "s.UN_ROW_APP"
      Push "$(SADIM_UN_ROW_APP)"
    ${Case} "s.UN_ROW_SHORTCUTS"
      Push "$(SADIM_UN_ROW_SHORTCUTS)"
    ${Case} "s.UN_ROW_DATA"
      Push "$(SADIM_UN_ROW_DATA)"
    ${Case} "s.UN_DELETE_DATA"
      Push "$(SADIM_UN_DELETE_DATA)"
    ${Case} "s.UN_DELETE_WARN"
      Push "$(SADIM_UN_DELETE_WARN)"
    ${Case} "s.UN_BUTTON"
      Push "$(SADIM_UN_BUTTON)"
    ${Case} "s.UN_BUTTON_DELETE"
      Push "$(SADIM_UN_BUTTON_DELETE)"
    ${Case} "s.UN_REMOVING_TITLE"
      Push "$(SADIM_UN_REMOVING_TITLE)"
    ${Case} "s.UN_LIVE_FILES"
      Push "$(SADIM_UN_LIVE_FILES)"
    ${Case} "s.UN_LIVE_DATA"
      Push "$(SADIM_UN_LIVE_DATA)"
    ${Case} "s.UN_DONE_TITLE"
      Push "$(SADIM_UN_DONE_TITLE)"
    ${Case} "s.UN_DONE_KEPT"
      Push "$(SADIM_UN_DONE_KEPT)"
    ${Case} "s.UN_DONE_DELETED"
      Push "$(SADIM_UN_DONE_DELETED)"
    ${Case} "s.UN_DONE_PENDING"
      Push "$(SADIM_UN_DONE_PENDING)"
    ${Case} "s.UN_FAILED_TITLE"
      Push "$(SADIM_UN_FAILED_TITLE)"
    ${Case} "s.UN_FAILED_LEAD"
      Push "$(SADIM_UN_FAILED_LEAD)"
    ${Default}
      Push $0
      Call un.SadimCommonGet
  ${EndSelect}
  Exch
  Pop $0
FunctionEnd

; Commands: "uninstall:<delete data 0 or 1>", "quit".
Function un.SadimAct
  Exch $0
  StrCpy $1 $0 10
  ${If} $1 == "uninstall:"
    StrCpy $SadimDelete $0 1 10
    Call un.SadimUninstallStart
  ${ElseIf} $0 == "quit"
    Call un.SadimClose
    Push "ok"
  ${Else}
    Push ""
  ${EndIf}
  Exch
  Pop $0
FunctionEnd

; Returns "started", "running" or "failed".
Function un.SadimUninstallStart
  Call un.SadimInUse
  Pop $0
  ${If} $0 == "true"
    Push "running"
    Return
  ${EndIf}

  ${GetSize} "$INSTDIR" "/S=0K" $SadimTotalKB $1 $2
  ; This same uninstaller, silent, in place (_?= keeps it from copying itself
  ; again); /DeleteData is patches/0023's switch. _?= names the folder
  ; helper.exe is in, as NSIS's own copy step does: un.onInit takes its
  ; parent as the install folder (un.UninstallUnOnInitCommon, common.nsh).
  ${If} $SadimDelete == "1"
    StrCpy $0 '"$EXEPATH" /S /DeleteData _?=$INSTDIR\uninstall'
  ${Else}
    StrCpy $0 '"$EXEPATH" /S _?=$INSTDIR\uninstall'
  ${EndIf}
  Call un.SadimRun
  ${If} $SadimChild == ""
    StrCpy $SadimExit "-1"
    Push "failed"
  ${Else}
    Push "started"
  ${EndIf}
FunctionEnd

; "<phase>|<percent>|<exit code>": phase is files, data, done or failed. The
; percent is the share of the folder's size already removed.
Function un.SadimUninstallProgress
  Call un.SadimChildState
  Pop $0
  ${If} $0 == "ok"
    ${If} ${FileExists} "$INSTDIR\${FileMainEXE}"
      ; Ended without an error code but left the program: no code to show.
      Push "failed|0|"
    ${Else}
      Push "done|100|0"
    ${EndIf}
    Return
  ${ElseIf} $0 == "failed"
    Push "failed|0|$SadimExit"
    Return
  ${EndIf}
  StrCpy $1 0
  ${If} ${FileExists} "$INSTDIR\*.*"
    ${GetSize} "$INSTDIR" "/S=0K" $1 $2 $3
  ${EndIf}
  StrCpy $4 0
  ${If} $SadimTotalKB > 0
    IntOp $4 $SadimTotalKB - $1
    IntOp $4 $4 * 96
    IntOp $4 $4 / $SadimTotalKB
  ${EndIf}
  ${If} $SadimDelete == "1"
  ${AndIf} $1 == 0
    Push "data|$4|"
  ${Else}
    Push "files|$4|"
  ${EndIf}
FunctionEnd
!endif ; SADIM_HELPER
