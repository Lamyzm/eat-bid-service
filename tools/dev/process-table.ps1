# 이 PC의 프로세스 목록을 한 번에 JSON으로 낸다(process-table.mjs만 부른다).
#
# CIM은 PID·부모·생성 시각·명령줄까지만 준다. 개발 서버의 명령줄은 `bun --watch e2e/support/...`처럼 상대 경로라
# 어느 worktree 것인지 모르므로, 실행기 이미지(ReadImages)만 프로세스 메모리에서 작업 폴더와 환경 변수 셋
# (CLAUDE_CODE_SESSION_ID, CLAUDE_PID, EATBID_HEAVY_LOCK)을 읽는다. 다른 환경 변수의 값은 꺼내지 않는다 — 비밀값이 섞여 있다.
param([string]$ReadImages = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class EatbidProcess {
  const uint QueryInformationAndReadMemory = 0x0410;
  // 64비트 PEB의 문서화되지 않은 자리다. 못 읽거나 값이 이상하면 null을 내고, 부르는 쪽은 "모름"으로 남긴다.
  const int PebParameters = 0x20, CurrentDirectory = 0x38, Environment = 0x80, EnvironmentSize = 0x3F0;
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll")] static extern bool IsWow64Process(IntPtr handle, out bool wow64);
  [DllImport("kernel32.dll")] static extern bool ReadProcessMemory(IntPtr handle, IntPtr address, byte[] buffer, IntPtr size, out IntPtr read);
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr handle, int kind, byte[] buffer, int size, out int length);
  static byte[] Read(IntPtr handle, long address, int size) {
    var buffer = new byte[size]; IntPtr read;
    return ReadProcessMemory(handle, new IntPtr(address), buffer, new IntPtr(size), out read) ? buffer : null;
  }
  public static string[] Read(int pid) {
    IntPtr handle = OpenProcess(QueryInformationAndReadMemory, false, pid);
    if (handle == IntPtr.Zero) return null;
    try {
      bool wow64; if (!IsWow64Process(handle, out wow64) || wow64) return null;
      var basic = new byte[48]; int length;
      if (NtQueryInformationProcess(handle, 0, basic, basic.Length, out length) != 0) return null;
      var pointer = Read(handle, BitConverter.ToInt64(basic, 8) + PebParameters, 8);
      if (pointer == null) return null;
      long parameters = BitConverter.ToInt64(pointer, 0);
      var folder = Read(handle, parameters + CurrentDirectory, 16);
      if (folder == null) return null;
      var folderText = Read(handle, BitConverter.ToInt64(folder, 8), BitConverter.ToUInt16(folder, 0));
      string cwd = folderText == null ? null : Encoding.Unicode.GetString(folderText), session = null, claude = null, readable = null, heavy = null;
      var block = Read(handle, parameters + Environment, 8); var blockSize = Read(handle, parameters + EnvironmentSize, 8);
      long size = blockSize == null ? 0 : BitConverter.ToInt64(blockSize, 0);
      if (block != null && size > 0 && size < 4194304) {
        var text = Read(handle, BitConverter.ToInt64(block, 0), (int)size);
        if (text != null) readable = "1";
        if (text != null) foreach (var pair in Encoding.Unicode.GetString(text).Split('\0')) {
          if (pair.StartsWith("CLAUDE_CODE_SESSION_ID=")) session = pair.Substring(23);
          else if (pair.StartsWith("CLAUDE_PID=")) claude = pair.Substring(11);
          else if (pair.StartsWith("EATBID_HEAVY_LOCK=")) heavy = pair.Substring(18);
        }
      }
      return new[] { cwd, session, claude, readable, heavy };
    } finally { CloseHandle(handle); }
  }
}
'@
$images = [Collections.Generic.HashSet[string]]::new([string[]]($ReadImages -split ','), [StringComparer]::OrdinalIgnoreCase)
$epoch = [DateTime]::new(1970, 1, 1, 0, 0, 0, [DateTimeKind]::Utc)
$rows = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CreationDate, CommandLine, ExecutablePath | ForEach-Object {
  $found = if ($images.Contains($_.Name) -or "$($_.ExecutablePath)" -match '\\ms-playwright\\') { [EatbidProcess]::Read([int]$_.ProcessId) } else { $null }
  [ordered]@{
    pid = [int]$_.ProcessId
    parentPid = [int]$_.ParentProcessId
    name = $_.Name
    startedAt = if ($_.CreationDate) { [long]($_.CreationDate.ToUniversalTime() - $epoch).TotalMilliseconds } else { $null }
    commandLine = $_.CommandLine
    executablePath = $_.ExecutablePath
    cwd = if ($found) { $found[0] } else { $null }
    environmentRead = [bool]($found -and $found[3])
    sessionId = if ($found) { $found[1] } else { $null }
    claudePid = if ($found -and $found[2]) { [int]$found[2] } else { $null }
    heavyToken = if ($found -and $found[4]) { $found[4] } else { $null }
  }
}
ConvertTo-Json -InputObject @($rows) -Compress -Depth 3
