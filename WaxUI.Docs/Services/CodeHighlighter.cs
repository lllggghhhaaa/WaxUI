using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace WaxUI.Docs.Services;

/// <summary>
/// Small regex highlighter for the Razor, C#, HTML, CSS and shell snippets the docs show.
/// It only has to be good enough for readable samples: markup is tokenized as tags,
/// attributes, strings and Razor transitions; the <c>@code { }</c> block and C# snippets as C#.
/// Output is HTML-encoded text with <c>tok-*</c> spans (colors in wwwroot/docs.css).
/// </summary>
public static partial class CodeHighlighter
{
    public static string Highlight(string code, string language = "razor")
    {
        code = code.Replace("\r\n", "\n");

        return language switch
        {
            "csharp" or "cs" => CSharp(code),
            "css" => Css(code),
            "json" => Json(code),
            "shell" or "bash" or "powershell" => Shell(code),
            _ => Razor(code),
        };
    }

    private static string Razor(string code)
    {
        var match = CodeBlockStart().Match(code);
        if (!match.Success) return Markup(code);

        // "@code" itself is a Razor keyword; the block body is C#.
        return Markup(code[..match.Index])
               + Span("keyword", "@code")
               + CSharp(code[(match.Index + "@code".Length)..]);
    }

    private static string Markup(string code) => Tokenize(code, MarkupToken(), m =>
    {
        if (m.Groups["comment"].Success) return Span("comment", m.Value);
        if (m.Groups["directive"].Success)
            return Span("keyword", m.Groups["directive"].Value) + CSharp(m.Groups["rest"].Value);
        if (m.Groups["tag"].Success)
        {
            var name = m.Groups["tag"].Value;
            var kind = char.IsUpper(name[0]) ? "component" : "tag";
            return Span("punct", m.Groups["open"].Value) + Span(kind, name);
        }
        if (m.Groups["close"].Success) return Span("punct", m.Value);
        if (m.Groups["attr"].Success) return Span("attr", m.Value);
        if (m.Groups["string"].Success) return Span("string", m.Value);
        if (m.Groups["razorkw"].Success) return Span("keyword", m.Value);
        if (m.Groups["razor"].Success) return Span("razor", m.Value);
        return Encode(m.Value);
    });

    private static string CSharp(string code) => Tokenize(code, CSharpToken(), m =>
    {
        if (m.Groups["comment"].Success) return Span("comment", m.Value);
        if (m.Groups["string"].Success) return Span("string", m.Value);
        if (m.Groups["number"].Success) return Span("number", m.Value);
        if (m.Groups["keyword"].Success) return Span("keyword", m.Value);
        if (m.Groups["method"].Success) return Span("method", m.Value);
        if (m.Groups["type"].Success) return Span("type", m.Value);
        return Encode(m.Value);
    });

    private static string Css(string code) => Tokenize(code, CssToken(), m =>
    {
        if (m.Groups["comment"].Success) return Span("comment", m.Value);
        if (m.Groups["string"].Success) return Span("string", m.Value);
        if (m.Groups["prop"].Success) return Span("attr", m.Value);
        if (m.Groups["atrule"].Success) return Span("keyword", m.Value);
        if (m.Groups["number"].Success) return Span("number", m.Value);
        return Encode(m.Value);
    });

    private static string Json(string code) => Tokenize(code, JsonToken(), m =>
    {
        if (m.Groups["key"].Success) return Span("attr", m.Value);
        if (m.Groups["string"].Success) return Span("string", m.Value);
        if (m.Groups["number"].Success) return Span("number", m.Value);
        if (m.Groups["keyword"].Success) return Span("keyword", m.Value);
        return Encode(m.Value);
    });

    private static string Shell(string code) => Tokenize(code, ShellToken(), m =>
    {
        if (m.Groups["comment"].Success) return Span("comment", m.Value);
        if (m.Groups["string"].Success) return Span("string", m.Value);
        if (m.Groups["command"].Success) return Span("method", m.Value);
        if (m.Groups["flag"].Success) return Span("attr", m.Value);
        return Encode(m.Value);
    });

    private static string Tokenize(string code, Regex tokens, Func<Match, string> render)
    {
        var html = new StringBuilder(code.Length * 2);
        var position = 0;

        foreach (Match m in tokens.Matches(code))
        {
            if (m.Length == 0) continue;
            html.Append(Encode(code[position..m.Index]));
            html.Append(render(m));
            position = m.Index + m.Length;
        }

        html.Append(Encode(code[position..]));
        return html.ToString();
    }

    private static string Span(string kind, string text) => $"<span class=\"tok-{kind}\">{Encode(text)}</span>";

    private static string Encode(string text) => WebUtility.HtmlEncode(text);

    [GeneratedRegex(@"^@code\b", RegexOptions.Multiline)]
    private static partial Regex CodeBlockStart();

    [GeneratedRegex("""
        (?<comment>@\*[\s\S]*?\*@|<!--[\s\S]*?-->)
        |(?<directive>@(?:using|inject|implements|inherits|page|rendermode|namespace|attribute|typeparam|layout)\b)(?<rest>[^\n]*)
        |(?<open></?)(?<tag>[A-Za-z][\w.:-]*)
        |(?<close>/?>)
        |(?<attr>@?[A-Za-z_][\w:.-]*(?=\s*=\s*["']))
        |(?<string>"[^"\n]*"|'[^'\n]*')
        |(?<razorkw>@(?:if|else|foreach|for|while|switch|do|try|catch|finally|lock|await)\b|\belse\b(?=\s*(?:if\b|\{)))
        |(?<razor>@\(|@[A-Za-z_][\w.]*)
        """, RegexOptions.IgnorePatternWhitespace)]
    private static partial Regex MarkupToken();

    [GeneratedRegex("""
        (?<comment>//[^\n]*|/\*[\s\S]*?\*/)
        |(?<string>"{3,}[\s\S]*?"{3,}|\$?@"(?:[^"]|"")*"|\$?"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)')
        |(?<number>\b\d[\d_]*(?:\.\d+)?[fFdDmMuUlL]?\b)
        |(?<keyword>\b(?:abstract|as|async|await|base|bool|break|byte|case|catch|char|class|const|continue|decimal|default|delegate|do|double|else|enum|event|false|finally|float|for|foreach|get|if|in|init|int|interface|internal|is|long|namespace|new|null|object|out|override|params|private|protected|public|readonly|record|ref|required|return|sealed|set|static|string|struct|switch|this|throw|true|try|typeof|uint|using|var|virtual|void|when|while|with|yield)\b)
        |(?<method>\b[A-Za-z_]\w*(?=\s*(?:<[\w<>, ?]*>)?\())
        |(?<type>\b[A-Z]\w*\b)
        """, RegexOptions.IgnorePatternWhitespace)]
    private static partial Regex CSharpToken();

    [GeneratedRegex("""
        (?<comment>/\*[\s\S]*?\*/)
        |(?<string>"[^"\n]*"|'[^'\n]*')
        |(?<atrule>@[\w-]+)
        |(?<prop>(?<=[{;\s])--?[A-Za-z][\w-]*(?=\s*:)|(?<=[{;\s])[a-z-]+(?=\s*:[^:]))
        |(?<number>-?\b\d+(?:\.\d+)?(?:px|rem|em|ms|s|%|vh|vw|fr)?\b)
        """, RegexOptions.IgnorePatternWhitespace)]
    private static partial Regex CssToken();

    [GeneratedRegex("""
        (?<key>"(?:[^"\\]|\\.)*"(?=\s*:))
        |(?<string>"(?:[^"\\]|\\.)*")
        |(?<number>-?\b\d+(?:\.\d+)?\b)
        |(?<keyword>\b(?:true|false|null)\b)
        """, RegexOptions.IgnorePatternWhitespace)]
    private static partial Regex JsonToken();

    [GeneratedRegex("""
        (?<comment>\#[^\n]*)
        |(?<string>"[^"\n]*"|'[^'\n]*')
        |(?<command>^\s*[\w.-]+|(?<=[|&;]\s*)[\w.-]+)
        |(?<flag>(?<=\s)--?[\w-]+)
        """, RegexOptions.IgnorePatternWhitespace | RegexOptions.Multiline)]
    private static partial Regex ShellToken();
}
