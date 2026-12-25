; Read by electron-builder (build/installer.nsh): what its Windows installer does differently here.

; Always for the current user, in their own folder: the page "for me / for all users" is not shown, since its second
; choice asks for administrator rights. Not for the uninstaller, which must find a copy installed for all users by an
; earlier version.
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    StrCpy $isForceCurrentInstall "1"
  !endif
!macroend

; Offers to erase the user's data. "No" is the default button, and the answer of a silent uninstall (/S).
!macro offerToEraseData DIR
  ${if} ${FileExists} "${DIR}\*.*"
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Do you also want to erase your MyCharts data?$\r$\n$\r$\nProfiles, drawings, watchlists, alerts, journal, scripts, saved keys, market data and the automatic backups, in:$\r$\n${DIR}$\r$\n$\r$\nNo: they stay on this computer, ready if you install MyCharts again.$\r$\nYes: they are erased for good." /SD IDNO IDNO keepData
    RMDir /r "${DIR}"
    ${if} ${FileExists} "${DIR}\*.*"
      MessageBox MB_OK|MB_ICONEXCLAMATION "Some files are in use and could not be erased. You can delete this folder yourself:$\r$\n${DIR}" /SD IDOK
    ${endIf}
    keepData:
  ${endIf}
!macroend

; "Start with the system" writes this value (its name is the appId): without the app, Windows would look for a missing
; program at each start. Nothing here runs when the uninstaller works inside an update. The data is not offered for a copy
; installed for all users: the uninstaller then runs as an administrator, whose data folder may be someone else's.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
    ${if} $installMode != "all"
      !insertmacro offerToEraseData "$APPDATA\MyCharts-public"
    ${endIf}
  ${endIf}
!macroend
