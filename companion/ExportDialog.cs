using System.Drawing;
using TenshoEdition.Companion.Conversion;
using YTSubConverter.Shared;
using YTSubConverter.Shared.Util;

namespace TenshoEdition.Companion;

/// <summary>
/// "Exportar YTT (YTSubConverter)": as opções por estilo da janela do YTSubConverter (tipos de sombra, karaokê,
/// destaque da palavra atual com as três cores e imagem de fundo) e o botão que grava o .ytt ao lado do .ass.
/// O que o YTSubConverter chama de "style options" é isso: ele não tem outras opções de conversão.
/// </summary>
internal sealed class ExportDialog : Form
{
    private readonly YttExportSession _session;
    private readonly bool _pt;
    private readonly ListBox _list = new() { IntegralHeight = false, DisplayMember = "Name" };
    private readonly CheckBox _glow = new() { AutoSize = true }, _bevel = new() { AutoSize = true }, _soft = new() { AutoSize = true }, _hard = new() { AutoSize = true };
    private readonly CheckBox _karaoke = new() { AutoSize = true }, _highlight = new() { AutoSize = true };
    private readonly TextBox _txtText = new() { Width = 70 }, _txtOutline = new() { Width = 70 }, _txtShadow = new() { Width = 70 };
    private readonly Button _btnText = new() { Width = 40, Height = 23 }, _btnOutline = new() { Width = 40, Height = 23 }, _btnShadow = new() { Width = 40, Height = 23 };
    private readonly Label _lblText = new() { AutoSize = true }, _lblOutline = new() { AutoSize = true }, _lblShadow = new() { AutoSize = true };
    private readonly Button _btnImage = new() { Width = 35, Height = 25 };
    private readonly Label _lblShadowTypes = new() { AutoSize = true };
    private readonly StylePreview _preview = new();
    private readonly Button _applyAll = new() { Height = 30, Dock = DockStyle.Top };
    private readonly Button _karaokeAll = new() { Height = 30, Dock = DockStyle.Top };
    private readonly Button _karaokeNone = new() { Height = 30, Dock = DockStyle.Top };
    private readonly Label _status = new() { AutoSize = false, AutoEllipsis = true, Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleLeft };
    private readonly Button _ok = new() { Width = 155, Height = 40 }, _cancel = new() { Width = 100, Height = 40 };
    private readonly ToolTip _tip = new();
    private bool _loading;

    public ExportDialog(YttExportSession session, bool portuguese, string? preselect = null)
    {
        _session = session;
        _pt = portuguese;
        Text = Tr("Exportar YTT (YTSubConverter)", "Export YTT (YTSubConverter)");
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        ShowInTaskbar = true;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(880, 640);
        Font = new Font("Segoe UI", 9f);
        BuildLayout();
        foreach (var s in session.Styles) _list.Items.Add(s);
        if (_list.Items.Count > 0) _list.SelectedIndex = Math.Max(0, session.Styles.ToList().FindIndex(s => s.Name == (preselect ?? "Default")));
        AcceptButton = _ok;
        CancelButton = _cancel;
    }

    private string Tr(string pt, string en) => _pt ? pt : en;

    /// <summary>
    /// Disposição do MainForm do YTSubConverter (MainForm.Designer.cs, coordenadas x1,2): grupo "Style options" com a lista de
    /// estilos à esquerda; à direita, "Shadow types" (Glow, Bevel, Soft, Hard) ao lado de "Use for karaoke" / "Highlight current
    /// word" e as três cores, e a prévia do estilo embaixo, com o botão da imagem de fundo no canto dela. O original tem ainda o
    /// arquivo de entrada e o Convert; aqui são o arquivo atual (informativo) e o Exportar.
    /// </summary>
    private void BuildLayout()
    {
        // duas linhas, uma por caminho, com reticências no fim se o caminho for longo (o texto inteiro vai na dica)
        Label PathLabel(string prefix, string path)
        {
            var l = new Label { AutoSize = false, AutoEllipsis = true, UseMnemonic = false, Dock = DockStyle.Top, Height = 24, Text = prefix + path };
            _tip.SetToolTip(l, path);
            return l;
        }
        var infoFile = PathLabel(Tr("Arquivo: ", "File: "), _session.AssPath);
        var infoOut = PathLabel(Tr("Saída: ", "Output: "), _session.YttPath);
        var info = new Panel { Dock = DockStyle.Top, Height = 62, Padding = new Padding(18, 8, 18, 0) };
        info.Controls.Add(infoOut);
        info.Controls.Add(infoFile);

        var group = new GroupBox { Text = Tr("Opções de estilo", "Style options"), Dock = DockStyle.Fill, Padding = new Padding(6, 6, 6, 6) };

        // esquerda: lista de estilos (233 x 1,2) e, embaixo, os botões "em todos"
        var left = new Panel { Dock = DockStyle.Left, Width = 284, Padding = new Padding(0, 0, 10, 0) };
        _applyAll.Text = Tr("Aplicar a todos os estilos", "Apply to all styles");
        _karaokeAll.Text = Tr("Karaokê em todos os estilos", "Karaoke on all styles");
        _karaokeNone.Text = Tr("Sem karaokê em todos os estilos", "Karaoke off on all styles");
        _tip.SetToolTip(_applyAll, Tr("Copia as opções do estilo selecionado (tipos de sombra, karaokê e cores) para todos os outros estilos.",
            "Copies the selected style's options (shadow types, karaoke and colors) to all other styles."));
        _tip.SetToolTip(_karaokeAll, Tr("Liga \"Usar para karaokê\" em todos os estilos.", "Turns \"Use for karaoke\" on for all styles."));
        _tip.SetToolTip(_karaokeNone, Tr("Desliga \"Usar para karaokê\" em todos os estilos.", "Turns \"Use for karaoke\" off for all styles."));
        var bulk = new Panel { Dock = DockStyle.Bottom, Height = 104, Padding = new Padding(0, 8, 0, 0) };
        foreach (var b in new[] { _karaokeNone, _karaokeAll, _applyAll }) { b.Margin = Padding.Empty; bulk.Controls.Add(b); }
        _list.Dock = DockStyle.Fill;
        left.Controls.Add(_list);
        left.Controls.Add(bulk);

        // direita: painel de opções (134 x 1,2 = 160) e prévia
        var right = new Panel { Dock = DockStyle.Fill };
        var options = new Panel { Dock = DockStyle.Top, Height = 176 };
        var shadowPanel = new Panel { Dock = DockStyle.Left, Width = 250 };
        _lblShadowTypes.Text = Tr("Tipos de sombra:", "Shadow types:");
        _lblShadowTypes.Location = new Point(10, 10);
        _glow.Text = Tr("Brilho (glow)", "Glow");
        _bevel.Text = Tr("Chanfro (bevel)", "Bevel");
        _soft.Text = Tr("Sombra suave", "Soft shadow");
        _hard.Text = Tr("Sombra dura", "Hard shadow");
        _glow.Location = new Point(31, 38);
        _bevel.Location = new Point(31, 64);
        _soft.Location = new Point(31, 90);
        _hard.Location = new Point(31, 116);
        shadowPanel.Controls.AddRange([_lblShadowTypes, _glow, _bevel, _soft, _hard]);

        var karaokePanel = new Panel { Dock = DockStyle.Fill };
        _karaoke.Text = Tr("Usar para karaokê", "Use for karaoke");
        _karaoke.Location = new Point(7, 8);
        _highlight.Text = Tr("Destacar a palavra atual", "Highlight current word");
        _highlight.Location = new Point(7, 38);
        _lblText.Text = Tr("Cor do texto:", "Text color:");
        _lblOutline.Text = Tr("Cor do contorno:", "Outline color:");
        _lblShadow.Text = Tr("Cor da sombra:", "Shadow color:");
        PlaceColorRow(_lblText, _txtText, _btnText, 68);
        PlaceColorRow(_lblOutline, _txtOutline, _btnOutline, 100);
        PlaceColorRow(_lblShadow, _txtShadow, _btnShadow, 132);
        karaokePanel.Controls.AddRange([_karaoke, _highlight, _lblText, _txtText, _btnText, _lblOutline, _txtOutline, _btnOutline,
            _lblShadow, _txtShadow, _btnShadow]);
        options.Controls.Add(karaokePanel);
        options.Controls.Add(shadowPanel);

        _preview.Dock = DockStyle.Fill;
        _btnImage.Anchor = AnchorStyles.Top | AnchorStyles.Right;
        _btnImage.FlatStyle = FlatStyle.Flat;   // a prévia é sempre escura: o botão também, nos dois temas
        _btnImage.BackColor = Color.FromArgb(0x40, 0x42, 0x4A);
        _btnImage.ForeColor = Color.White;
        _btnImage.Font = new Font("Segoe UI", 10f, FontStyle.Bold);
        _preview.Controls.Add(_btnImage);
        right.Controls.Add(_preview);
        right.Controls.Add(options);

        group.Controls.Add(right);
        group.Controls.Add(left);

        // embaixo: aviso/status à esquerda, Cancelar e Exportar (Convert 129 x 38 no original) à direita
        _ok.Text = Tr("Exportar", "Export");
        _cancel.Text = Tr("Cancelar", "Cancel");
        _cancel.DialogResult = DialogResult.Cancel;
        var bottom = new TableLayoutPanel { Dock = DockStyle.Bottom, Height = 62, Padding = new Padding(18, 10, 18, 10), ColumnCount = 3, RowCount = 1 };
        bottom.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        bottom.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 112));
        bottom.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 167));
        _cancel.Anchor = _ok.Anchor = AnchorStyles.Right;
        bottom.Controls.Add(_status, 0, 0);
        bottom.Controls.Add(_cancel, 1, 0);
        bottom.Controls.Add(_ok, 2, 0);

        var body = new Panel { Dock = DockStyle.Fill, Padding = new Padding(18, 4, 18, 0) };
        body.Controls.Add(group);
        Controls.Add(body);
        Controls.Add(info);
        Controls.Add(bottom);
        _btnImage.Location = new Point(_preview.Width - _btnImage.Width - 4, 4);
        _preview.Resize += (_, _) => _btnImage.Location = new Point(_preview.Width - _btnImage.Width - 4, 4);

        _list.SelectedIndexChanged += (_, _) => LoadStyle();
        _glow.CheckedChanged += (_, _) => SetShadow(ShadowType.Glow, _glow);
        _bevel.CheckedChanged += (_, _) => SetShadow(ShadowType.Bevel, _bevel);
        _soft.CheckedChanged += (_, _) => SetShadow(ShadowType.SoftShadow, _soft);
        _hard.CheckedChanged += (_, _) => SetShadow(ShadowType.HardShadow, _hard);
        _karaoke.CheckedChanged += (_, _) => { if (_loading || Current is not { } c) return; StyleOptionRules.SetKaraoke(c.Options, _karaoke.Checked); LoadStyle(); };
        _highlight.CheckedChanged += (_, _) => { if (_loading || Current is not { } c) return; StyleOptionRules.SetHighlight(c.Style, c.Options, _highlight.Checked); LoadStyle(); };
        HookColor(_txtText, _btnText, (o, col) => o.CurrentWordTextColor = col);
        HookColor(_txtOutline, _btnOutline, (o, col) => o.CurrentWordOutlineColor = col);
        HookColor(_txtShadow, _btnShadow, (o, col) => o.CurrentWordShadowColor = col);
        _btnImage.Click += (_, _) => PickImage();
        _applyAll.Click += (_, _) =>
        {
            if (Current is not { } c) return;
            int n = _session.ApplyToAll(c);
            LoadStyle();
            _status.Text = Tr($"Opções de \"{c.Name}\" aplicadas a {n} estilo(s).", $"Options of \"{c.Name}\" applied to {n} style(s).");
        };
        _karaokeAll.Click += (_, _) =>
        {
            int n = _session.SetKaraokeAll(true);
            LoadStyle();
            _status.Text = Tr($"Karaokê ligado em {n} estilo(s).", $"Karaoke turned on for {n} style(s).");
        };
        _karaokeNone.Click += (_, _) =>
        {
            int n = _session.SetKaraokeAll(false);
            LoadStyle();
            _status.Text = Tr($"Karaokê desligado em {n} estilo(s).", $"Karaoke turned off for {n} style(s).");
        };
        _ok.Click += (_, _) => DoExport();
    }

    private void PlaceColorRow(Label label, TextBox box, Button btn, int y)
    {
        label.Location = new Point(37, y + 4);
        box.Location = new Point(170, y);
        btn.Location = new Point(246, y - 1);
    }

    private ExportStyle? Current => _list.SelectedItem as ExportStyle;

    private void SetShadow(ShadowType t, CheckBox box)
    {
        if (_loading || Current is not { } c || c.Builtin) return;
        c.Options.SetShadowTypeEnabled(t, box.Checked);
    }

    private void HookColor(TextBox box, Button btn, Action<AssStyleOptions, Color> set)
    {
        box.TextChanged += (_, _) =>
        {
            if (_loading || Current is not { } c || !box.Enabled) return;
            var col = StyleOptionRules.ParseColor(box.Text);
            btn.BackColor = col.IsEmpty ? SystemColors.Control : col;
            set(c.Options, col);
        };
        btn.Click += (_, _) =>
        {
            using var dlg = new ColorDialog { FullOpen = true, Color = StyleOptionRules.ParseColor(box.Text) is { IsEmpty: false } cur ? cur : Color.White };
            if (dlg.ShowDialog(this) == DialogResult.OK) box.Text = ColorUtil.ToHtml(dlg.Color);
        };
    }

    private void PickImage()
    {
        if (Current is not { } c || c.Builtin) return;
        if (c.Options.HasExistingBackgroundImage) c.Options.BackgroundImagePath = null;
        else
        {
            using var dlg = new OpenFileDialog { Filter = Tr("Imagens", "Images") + "|*.png;*.jpg;*.jpeg;*.bmp;*.gif|*.*|*.*" };
            if (dlg.ShowDialog(this) != DialogResult.OK) return;
            c.Options.BackgroundImagePath = dlg.FileName;
        }
        LoadStyle();
    }

    /// <summary>Preenche os controles com as opções do estilo selecionado (mesmas regras de habilitar do YTSubConverter).</summary>
    private void LoadStyle()
    {
        if (Current is not { } c) return;
        _loading = true;
        var st = c.Style;
        var o = c.Options;
        bool edit = !c.Builtin;
        bool shadowOn = edit && StyleOptionRules.ShadowTypesEnabled(st);
        _lblShadowTypes.Enabled = _bevel.Enabled = _soft.Enabled = _hard.Enabled = shadowOn;
        _glow.Checked = StyleOptionRules.IsShadowTypeOn(st, o, ShadowType.Glow);
        _glow.Enabled = shadowOn && !StyleOptionRules.GlowLocked(st);
        _bevel.Checked = StyleOptionRules.IsShadowTypeOn(st, o, ShadowType.Bevel);
        _soft.Checked = StyleOptionRules.IsShadowTypeOn(st, o, ShadowType.SoftShadow);
        _hard.Checked = StyleOptionRules.IsShadowTypeOn(st, o, ShadowType.HardShadow);

        _karaoke.Enabled = edit;
        _karaoke.Checked = o.IsKaraoke;
        _highlight.Enabled = edit && o.IsKaraoke;
        _highlight.Checked = StyleOptionRules.HighlightOn(o);
        SetColor(_lblText, _txtText, _btnText, edit && _highlight.Checked, o.CurrentWordTextColor);
        SetColor(_lblOutline, _txtOutline, _btnOutline, edit && StyleOptionRules.OutlineColorEnabled(st, o), o.CurrentWordOutlineColor);
        SetColor(_lblShadow, _txtShadow, _btnShadow, edit && StyleOptionRules.ShadowColorEnabled(st, o), o.CurrentWordShadowColor);

        _btnImage.Enabled = edit;
        _btnImage.Text = o.HasExistingBackgroundImage ? "×" : "...";
        _tip.SetToolTip(_btnImage, o.HasExistingBackgroundImage
            ? Tr("Remover a imagem de fundo: ", "Clear the background image: ") + o.BackgroundImagePath
            : Tr("Escolher a imagem de fundo", "Select a background image"));
        _preview.SetStyle(c);
        _status.Text = c.Builtin
            ? Tr("Estilo padrão embutido do YTSubConverter: as opções dele não são editáveis.", "Built-in YTSubConverter style: its options are not editable.")
            : Tr("As opções ficam salvas em ", "Options are saved in ") + _session.StyleOptionsFile + Tr(" e valem também para o Preview YT.", " and also apply to the YT Preview.");
        _loading = false;
    }

    private static void SetColor(Label label, TextBox box, Button btn, bool enabled, Color color)
    {
        label.Enabled = box.Enabled = btn.Enabled = enabled;
        box.Text = enabled ? ColorUtil.ToHtml(color) : "";
        btn.BackColor = enabled && !color.IsEmpty ? color : SystemColors.Control;
    }

    private void DoExport()
    {
        try
        {
            if (File.Exists(_session.YttPath))
            {
                var r = MessageBox.Show(this,
                    Tr("O arquivo já existe:\n", "The file already exists:\n") + _session.YttPath + "\n\n" + Tr("Sobrescrever?", "Overwrite it?"),
                    Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                if (r != DialogResult.Yes) return;
            }
            _session.SaveOptions();
            _session.Export();
            DialogResult = DialogResult.OK;
            Close();
        }
        catch (Exception e)
        {
            MessageBox.Show(this, Tr("Falha ao exportar: ", "Export failed: ") + e.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    /// <summary>Imagem da janela (para a documentação e os testes de interface).</summary>
    public void SaveScreenshot(string png)
    {
        Show();
        Application.DoEvents();
        using var bmp = new Bitmap(Width, Height);
        DrawToBitmap(bmp, new Rectangle(0, 0, Width, Height));
        bmp.Save(png, System.Drawing.Imaging.ImageFormat.Png);
        Close();
    }
}

/// <summary>
/// Prévia simples do estilo selecionado (o YTSubConverter mostra uma página HTML): texto de exemplo com a cor do estilo, o
/// contorno (brilho ou caixa), a sombra (suave, dura ou chanfro) e, com karaokê, a palavra atual com as cores do destaque.
/// É uma aproximação para escolher as opções; a conversão real é a da biblioteca.
/// </summary>
internal sealed class StylePreview : Control
{
    private ExportStyle? _style;

    public StylePreview()
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        BackColor = Color.FromArgb(0x2A, 0x2C, 0x33);
        MinimumSize = new Size(40, 40);
    }

    public void SetStyle(ExportStyle style)
    {
        _style = style;
        Invalidate();
    }

    private static Color WithAlpha(Color c, int a) => Color.FromArgb(Math.Clamp(a, 0, 255), c.R, c.G, c.B);

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(BackColor);
        if (_style is not { } st) return;
        var o = st.Options;
        var a = st.Style;
        try
        {
            if (o.HasExistingBackgroundImage)
            {
                using var img = Image.FromFile(o.BackgroundImagePath!);
                g.DrawImage(img, ClientRectangle);
            }
        }
        catch { /* imagem inválida: só o fundo liso */ }

        g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        float size = Math.Clamp(Height / 4.2f, 14f, 40f);
        var fs = (a.Bold ? FontStyle.Bold : 0) | (a.Italic ? FontStyle.Italic : 0) | (a.Underline ? FontStyle.Underline : 0);
        using var family = FontFamilyOrDefault(a.Font);
        string left = o.IsKaraoke ? "Sample " : "Sample text 123";
        string right = o.IsKaraoke ? "karaoke" : "";
        using var sf = new StringFormat(StringFormat.GenericTypographic) { FormatFlags = StringFormatFlags.MeasureTrailingSpaces };
        float wl = MeasurePath(g, left, family, fs, size, sf).Width;
        float wr = right.Length > 0 ? MeasurePath(g, right, family, fs, size, sf).Width : 0;
        float total = wl + wr;
        float x = Math.Max(8, (Width - total) / 2f), y = Math.Max(8, (Height - size * 1.3f) / 2f);

        if (a.HasOutlineBox)   // contorno em caixa: retângulo atrás do texto, na cor do contorno
        {
            using var br = new SolidBrush(a.OutlineColor);
            g.FillRectangle(br, x - 6, y - 3, total + 12, size * 1.35f + 6);
        }

        var sungText = o.IsKaraoke && !o.CurrentWordTextColor.IsEmpty ? o.CurrentWordTextColor : a.PrimaryColor;
        var sungOutline = o.IsKaraoke && !o.CurrentWordOutlineColor.IsEmpty ? o.CurrentWordOutlineColor : a.OutlineColor;
        var sungShadow = o.IsKaraoke && !o.CurrentWordShadowColor.IsEmpty ? o.CurrentWordShadowColor : a.ShadowColor;
        // karaokê: a parte "cantada" (esquerda) usa o destaque da palavra atual; o resto, a cor secundária do estilo
        DrawPart(g, left, family, fs, size, sf, x, y, st, sungText, sungOutline, sungShadow);
        if (right.Length > 0)
            DrawPart(g, right, family, fs, size, sf, x + wl, y, st, a.SecondaryColor.A == 0 ? a.PrimaryColor : a.SecondaryColor, a.OutlineColor, a.ShadowColor);
    }

    private static FontFamily FontFamilyOrDefault(string name)
    {
        try { return new FontFamily(name); } catch (ArgumentException) { return new FontFamily("Segoe UI"); }
    }

    private static RectangleF MeasurePath(Graphics g, string text, FontFamily f, FontStyle fs, float size, StringFormat sf)
    {
        using var p = new System.Drawing.Drawing2D.GraphicsPath();
        p.AddString(text, f, (int)fs, size, new PointF(0, 0), sf);
        return p.GetBounds().IsEmpty ? new RectangleF(0, 0, size * text.Length * 0.5f, size) : new RectangleF(0, 0, p.GetBounds().Right, size);
    }

    private static void DrawPart(Graphics g, string text, FontFamily f, FontStyle fs, float size, StringFormat sf, float x, float y,
        ExportStyle st, Color fill, Color outline, Color shadow)
    {
        var a = st.Style;
        var o = st.Options;
        using var path = new System.Drawing.Drawing2D.GraphicsPath();
        path.AddString(text, f, (int)fs, size, new PointF(x, y), sf);
        float d = Math.Max(1.5f, size / 12f);

        void Offset(float dx, float dy, Color c)
        {
            using var m = new System.Drawing.Drawing2D.Matrix();
            m.Translate(dx, dy);
            using var cp = (System.Drawing.Drawing2D.GraphicsPath)path.Clone();
            cp.Transform(m);
            using var br = new SolidBrush(c);
            g.FillPath(br, cp);
        }

        if (a.HasShadow)
        {
            if (o.ShadowTypes.Contains(ShadowType.SoftShadow))
                for (int i = 3; i >= 1; i--) Offset(d * 1.6f + i, d * 1.6f + i, WithAlpha(shadow, 60));
            if (o.ShadowTypes.Contains(ShadowType.HardShadow))
                for (int i = 1; i <= 3; i++) Offset(d * i, d * i, shadow);
            if (o.ShadowTypes.Contains(ShadowType.Bevel))
            {
                Offset(-d / 2, -d / 2, Color.FromArgb(200, 255, 255, 255));
                Offset(d / 2, d / 2, WithAlpha(shadow, 220));
            }
        }
        bool glow = a.HasOutline && !a.HasOutlineBox;
        if (glow)
        {
            using var pen = new Pen(WithAlpha(outline, o.ShadowTypes.Contains(ShadowType.Glow) ? 110 : 255), d * 2.2f) { LineJoin = System.Drawing.Drawing2D.LineJoin.Round };
            g.DrawPath(pen, path);
        }
        using var fillBrush = new SolidBrush(fill);
        g.FillPath(fillBrush, path);
    }

}
