Unicode True
Name "לוח יהודי"
OutFile "../release/JewishCalendarSetup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\JewishCalendar"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show

!include "MUI2.nsh"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Jewish Calendar.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Function CheckInstalledProgram
  StrCpy $1 0
  check:
    IfFileExists "$INSTDIR\Jewish Calendar.exe" 0 ready
    ClearErrors
    FileOpen $0 "$INSTDIR\Jewish Calendar.exe" a
    IfErrors blocked
    FileClose $0
    Goto ready
  blocked:
    IntCmp $1 12 prompt 0 prompt
    IntOp $1 $1 + 1
    Sleep 250
    Goto check
  prompt:
    IfSilent cancelled
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "אין אפשרות לעדכן את לוח יהודי כרגע. אם הלוח פתוח, לחץ לחיצה ימנית על הסמל שלו ליד שעון Windows ובחר יציאה. לאחר מכן לחץ נסה שנית." IDRETRY check
  cancelled:
    SetErrorLevel 2
    Quit
  ready:
FunctionEnd

Section
  Call CheckInstalledProgram
  SetOutPath "$INSTDIR"
  File /r "../release/Jewish Calendar-win32-x64/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\לוח יהודי"
  CreateShortcut "$SMPROGRAMS\לוח יהודי\לוח יהודי.lnk" "$INSTDIR\Jewish Calendar.exe"
  CreateShortcut "$SMPROGRAMS\לוח יהודי\הסרת לוח יהודי.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\JewishCalendar" "DisplayName" "לוח יהודי"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\JewishCalendar" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Classes\AppUserModelId\org.jewishcalendar.app" "DisplayName" "לוח יהודי"
SectionEnd

Section "Uninstall"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "JewishCalendar"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\JewishCalendar"
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\org.jewishcalendar.app"
  RMDir /r "$SMPROGRAMS\לוח יהודי"
  RMDir /r "$INSTDIR"
SectionEnd
