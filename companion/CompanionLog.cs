using System.Text;

namespace TenshoEdition.Companion;

/// <summary>
/// Log simples do companion/serviço em %LOCALAPPDATA%\TenshoEdition\companion.log.
/// Serve para descobrir a causa de travamentos sem depender do Windows Error Reporting.
/// </summary>
public static class CompanionLog
{
    private static readonly object Gate = new();
    private const long MaxBytes = 512 * 1024;

    public static string FilePath => Path.Combine(AppPaths.Local, "companion.log");

    public static void Write(string message)
    {
        try
        {
            lock (Gate)
            {
                Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
                try
                {
                    var fi = new FileInfo(FilePath);
                    if (fi.Exists && fi.Length > MaxBytes)
                        File.Move(FilePath, FilePath + ".old", true);
                }
                catch { /* se não der para rotacionar, só anexa */ }
                string line = $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss.fff}] {message}{Environment.NewLine}";
                File.AppendAllText(FilePath, line, new UTF8Encoding(false));
            }
        }
        catch { /* o log nunca pode derrubar o app */ }
    }

    public static void Exception(string context, Exception e)
    {
        Write($"{context}: {e}");
    }
}
