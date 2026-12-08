; Clean up older Lodica installs, then make sure the Start menu entry exists so Windows search finds the app.

!macro customInit
  StrCpy $0 0
  lodicaEnum:
    EnumRegKey $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" lodicaEnumDone
    IntOp $0 $0 + 1
    StrCmp $1 "${UNINSTALL_APP_KEY}" lodicaEnum
    ReadRegStr $2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    StrCpy $3 $2 6
    StrCmp $3 "Lodica" 0 lodicaEnum
    ReadRegStr $4 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "QuietUninstallString"
    StrCmp $4 "" lodicaEnum
    ; each entry once: an uninstaller can return before its key is gone, so never rescan from the start
    ExecWait '$4'
    Goto lodicaEnum
  lodicaEnumDone:
!macroend

!macro customInstall
  ; stale shortcuts from older builds
  Delete "$DESKTOP\Lodica Browser.lnk"
  Delete "$SMPROGRAMS\Lodica Browser.lnk"
  Delete "$SMPROGRAMS\Lodica Browser\Lodica Browser.lnk"
  RMDir "$SMPROGRAMS\Lodica Browser"
  ; make sure the Start menu entry exists and carries the app id (Windows search indexes it)
  IfFileExists "$SMPROGRAMS\Lodica.lnk" +2 0
    CreateShortCut "$SMPROGRAMS\Lodica.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
  WinShell::SetLnkAUMI "$SMPROGRAMS\Lodica.lnk" "${APP_ID}"
  ; --- default apps entries ---
  WriteRegStr HKCU "Software\Classes\LodicaURL" "" "Lodica URL"
  WriteRegStr HKCU "Software\Classes\LodicaURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\LodicaURL\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Classes\LodicaHTML" "" "Lodica HTML document"
  WriteRegStr HKCU "Software\Classes\LodicaHTML\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Classes\LodicaPDF" "" "Lodica PDF document"
  WriteRegStr HKCU "Software\Classes\LodicaPDF\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica" "" "Lodica"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities" "ApplicationName" "Lodica"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities" "ApplicationDescription" "Lodica browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities\URLAssociations" "http" "LodicaURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities\URLAssociations" "https" "LodicaURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities\FileAssociations" ".htm" "LodicaHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities\FileAssociations" ".html" "LodicaHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\Capabilities\FileAssociations" ".pdf" "LodicaPDF"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Lodica\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr HKCU "Software\RegisteredApplications" "Lodica" "Software\Clients\StartMenuInternet\Lodica\Capabilities"
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Lodica"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Lodica"
  DeleteRegKey HKCU "Software\Classes\LodicaURL"
  DeleteRegKey HKCU "Software\Classes\LodicaHTML"
  DeleteRegKey HKCU "Software\Classes\LodicaPDF"
!macroend
