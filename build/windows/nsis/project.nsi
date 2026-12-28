# Sokgi's installer for Windows (NSIS, https://nsis.sourceforge.io/Docs/).
#
# It installs for the current user only, so Windows doesn't ask for an
# administrator. `wails3 task windows:package` builds it and passes in:
#   ARG_WAILS_AMD64_BINARY  the path of Sokgi.exe
#   ENGINE_DIR              the folder with the DLLs of the speech engine
#
# The app runs it for updates as `Sokgi-setup.exe /S /UPDATE`: without windows,
# and Sokgi opens again at the end (see internal/desktop/platform_windows.go).
Unicode true

!define INFO_PROJECTNAME "Sokgi"
!define WAILS_INSTALL_SCOPE "user"
!define UNINST_KEY_NAME "sh.paak.sokgi"
!include "wails_tools.nsh"
!include "MUI2.nsh"
!include "LogicLib.nsh"

Name "${INFO_PRODUCTNAME}"
OutFile "..\..\..\bin\Sokgi-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Sokgi"
SetCompressor /SOLID lzma
ManifestDPIAware true

VIProductVersion "${INFO_PRODUCTVERSION}.0"
VIFileVersion    "${INFO_PRODUCTVERSION}.0"
VIAddVersionKey "CompanyName"     "${INFO_COMPANYNAME}"
VIAddVersionKey "FileDescription" "${INFO_PRODUCTNAME} Installer"
VIAddVersionKey "ProductVersion"  "${INFO_PRODUCTVERSION}"
VIAddVersionKey "FileVersion"     "${INFO_PRODUCTVERSION}"
VIAddVersionKey "LegalCopyright"  "${INFO_COPYRIGHT}"
VIAddVersionKey "ProductName"     "${INFO_PRODUCTNAME}"

!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${PRODUCT_EXECUTABLE}"

# There is no page to choose a folder. In the user's own folder, an update never
# needs an administrator, and the uninstaller knows that all files are Sokgi's.
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Korean"

LangString StillOpen ${LANG_ENGLISH} "Sokgi is still running. Right-click its icon in the taskbar's corner, choose Quit Sokgi, and then try again."
LangString StillOpen ${LANG_KOREAN} "Sokgi가 아직 실행 중입니다. 작업 표시줄 모서리의 아이콘을 마우스 오른쪽 버튼으로 눌러 종료한 다음 다시 시도하세요."
LangString NeedsWindows10 ${LANG_ENGLISH} "Sokgi needs a 64-bit version of Windows 10 or later."
LangString NeedsWindows10 ${LANG_KOREAN} "Sokgi를 사용하려면 64비트 Windows 10 이상이 필요합니다."

# Windows doesn't let anybody write to a program that is running. After "Restart
# to update", Sokgi needs a moment to close, so wait up to 30 seconds.
!macro waitUntilClosed
    ${If} ${FileExists} "$INSTDIR\${PRODUCT_EXECUTABLE}"
        StrCpy $1 0
        ${Do}
            ClearErrors
            FileOpen $0 "$INSTDIR\${PRODUCT_EXECUTABLE}" a
            ${IfNot} ${Errors}
                FileClose $0
                ${ExitDo}
            ${EndIf}
            IntOp $1 $1 + 1
            ${If} $1 > 60
                MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(StillOpen)" /SD IDCANCEL IDRETRY +2
                Abort
                StrCpy $1 0
            ${EndIf}
            Sleep 500
        ${Loop}
    ${EndIf}
!macroend

!macro deleteProgram
    Delete "$INSTDIR\${PRODUCT_EXECUTABLE}"
    Delete "$INSTDIR\tinyasr.exe"
    Delete "$INSTDIR\tinyasr-source.tar.gz"
    Delete "$INSTDIR\libtranscribe.dll"
    Delete "$INSTDIR\libstdc++-6.dll"
    Delete "$INSTDIR\libgcc_s_seh-1.dll"
    Delete "$INSTDIR\libwinpthread-1.dll"
    Delete "$INSTDIR\ggml*.dll"
    Delete "$INSTDIR\LICENSE"
    Delete "$INSTDIR\THIRD_PARTY_NOTICES.txt"
!macroend

Function .onInit
    ${IfNot} ${AtLeastWin10}
    ${OrIfNot} ${RunningX64}
        MessageBox MB_OK|MB_ICONSTOP "$(NeedsWindows10)" /SD IDOK
        Abort
    ${EndIf}
FunctionEnd

Section
    SetShellVarContext current
    !insertmacro waitUntilClosed
    !insertmacro wails.webview2runtime

    SetOutPath $INSTDIR
    !insertmacro deleteProgram # An older engine may have had other DLLs.
    File "/oname=${PRODUCT_EXECUTABLE}" "${ARG_WAILS_AMD64_BINARY}"
    File "${ENGINE_DIR}\*.dll"
    File "${ENGINE_DIR}\tinyasr.exe"
    File "${ENGINE_DIR}\tinyasr-source.tar.gz"
    File "..\..\..\LICENSE"
    File "..\..\..\THIRD_PARTY_NOTICES.txt"

    CreateShortcut "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    !insertmacro wails.writeUninstaller

    ${GetParameters} $0
    ClearErrors
    ${GetOptions} $0 "/UPDATE" $1
    ${IfNot} ${Errors}
        Exec '"$INSTDIR\${PRODUCT_EXECUTABLE}"'
    ${EndIf}
SectionEnd

# Recordings and Models stay, as when an app is deleted on a Mac. They are in
# %APPDATA%\sh.paak.sokgi and %LOCALAPPDATA%\sh.paak.sokgi.
Section "uninstall"
    SetShellVarContext current
    !insertmacro waitUntilClosed
    !insertmacro deleteProgram
    Delete "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk"
    !insertmacro wails.deleteUninstaller
    RMDir "$INSTDIR" # Only if it is empty now.
SectionEnd
