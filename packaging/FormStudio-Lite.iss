; Inno Setup 6.3 or newer. Paths are relative to this script.
[Setup]
AppId=FormStudioLite
AppName=Form Studio Lite
AppVersion=1.0.0
AppVerName=Form Studio Lite
DefaultDirName={localappdata}\Programs\Form Studio Lite
PrivilegesRequired=lowest
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
MinVersion=10.0
DisableProgramGroupPage=yes
DisableWelcomePage=no
WizardStyle=modern
SetupIconFile=..\build\desktop\FormStudio.ico
UninstallDisplayIcon={app}\FormStudio-Lite.exe
OutputDir=..\dist
OutputBaseFilename=FormStudio-Lite-Setup
Compression=lzma2/fast
SolidCompression=yes
DiskSpanning=no
SetupLogging=yes
RestartApplications=no
ChangesEnvironment=no

[Tasks]
Name: "desktopicon"; Description: "Add a shortcut to my desktop"; GroupDescription: "Shortcuts"

[Files]
Source: "..\dist\FormStudio-Lite\*"; Excludes: "*.gguf"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
; A quantized model compresses poorly. Store once with built-in integrity verification.
Source: "..\dist\FormStudio-Lite\runtime\*.gguf"; DestDir: "{app}\runtime"; Flags: ignoreversion nocompression

[Icons]
Name: "{userprograms}\Form Studio Lite"; Filename: "{app}\FormStudio-Lite.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\Form Studio Lite"; Filename: "{app}\FormStudio-Lite.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\FormStudio-Lite.exe"; WorkingDir: "{app}"; Description: "Open Form Studio Lite"; Flags: nowait postinstall skipifsilent
