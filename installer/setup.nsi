; ---------------------------------------------------------------
; cocoNut MP3 설치 파일 (Windows, NSIS)
; 결과 파일 이름은 cocoNut-Setup.exe (cocoNut-MP3 로 시작하면 자동 업데이트가 헷갈림)
;   GitHub 에서는 .github/workflows/setup.yml 이 최신 릴리스에 붙인다
;   만드는 법: makensis -DVER=26.12.09-2 -DSRC=<zip 푼 폴더> -DOUT=<결과 exe> setup.nsi
;   설치 위치: 내 계정의 %LOCALAPPDATA%\Programs\cocoNut MP3 (관리자 권한 필요 없음)
;   → 프로그램 안의 자동 업데이트가 exe 를 바꿀 수 있도록 Program Files 에 넣지 않는다
;   설정 · 재생목록(%APPDATA%\CLAD & CO Boombox Player)은 설치 · 지우기에서 건드리지 않는다
; ---------------------------------------------------------------

Unicode true
!include "MUI2.nsh"

!define APP "cocoNut MP3"
!define EXE "cocoNut-MP3.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\cocoNut MP3"

Name "${APP} ${VER}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\cocoNut MP3"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "PalmtreeSoft · cocoNut MP3 ${VER}"

VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "ProductVersion" "${VER}"
VIAddVersionKey "FileDescription" "${APP} 설치"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "CompanyName" "PalmtreeSoft"
VIAddVersionKey "LegalCopyright" "PalmtreeSoft"

!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "${APP} ${VER} 설치"
!define MUI_WELCOMEPAGE_TEXT "붐박스 모양의 MP3 · 라디오 · 유튜브 플레이어 cocoNut MP3 를 설치합니다.$\r$\n$\r$\n관리자 권한 없이 내 계정에 설치되고, 새 버전이 나오면 프로그램 안에서 스스로 업데이트합니다.$\r$\n$\r$\n이미 켜져 있으면 설치하는 동안 닫습니다. 설정과 재생목록은 그대로 남습니다."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "cocoNut MP3 바로 실행"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Korean"


Section "cocoNut MP3"

    ; 켜져 있으면 닫는다 (exe 를 덮어쓸 수 있도록)
    nsExec::Exec 'taskkill /F /IM "${EXE}"'
    Sleep 800

    SetOutPath "$INSTDIR"
    SetOverwrite on
    File "${SRC}\${EXE}"

    SetOutPath "$INSTDIR\bin"
    File "${SRC}\bin\ffmpeg.exe"
    File "${SRC}\bin\yt-dlp.exe"

    SetOutPath "$INSTDIR"
    WriteUninstaller "$INSTDIR\uninstall.exe"

    CreateShortCut "$DESKTOP\cocoNut MP3.lnk" "$INSTDIR\${EXE}"
    CreateDirectory "$SMPROGRAMS\cocoNut MP3"
    CreateShortCut "$SMPROGRAMS\cocoNut MP3\cocoNut MP3.lnk" "$INSTDIR\${EXE}"
    CreateShortCut "$SMPROGRAMS\cocoNut MP3\cocoNut MP3 지우기.lnk" "$INSTDIR\uninstall.exe"

    ; 설정 > 앱 목록에 보이도록
    WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APP}"
    WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VER}"
    WriteRegStr HKCU "${UNKEY}" "Publisher" "PalmtreeSoft"
    WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
    WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
    WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
    WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1

SectionEnd


Section "Uninstall"

    nsExec::Exec 'taskkill /F /IM "${EXE}"'
    Sleep 800

    Delete "$DESKTOP\cocoNut MP3.lnk"
    RMDir /r "$SMPROGRAMS\cocoNut MP3"

    ; 프로그램 파일만 지운다 (자동 업데이트가 남긴 .old 같은 파일 포함)
    RMDir /r "$INSTDIR\bin"
    Delete "$INSTDIR\cocoNut-MP3*.exe"
    Delete "$INSTDIR\*.old"
    Delete "$INSTDIR\uninstall.exe"
    RMDir "$INSTDIR"

    DeleteRegKey HKCU "${UNKEY}"

SectionEnd
