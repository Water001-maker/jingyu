// Local, single-shot Windows OCR. Only the explicit photo mode returns image bytes.
// No file output, network, clipboard access or application automation.
using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Imaging;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text.RegularExpressions;
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

class Scene {
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int left,top,right,bottom; }
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    delegate bool Visit(IntPtr window, IntPtr arg);
    [DllImport("user32")] static extern bool EnumWindows(Visit visit, IntPtr arg);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out Rect rect);
    [DllImport("user32")] static extern int GetWindowLong(IntPtr h, int index);
    [DllImport("user32")] static extern int GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder title,int len);
    [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr mode);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h,int attr,out int v,int size);
    static bool Private(string s) {
        s=String.Concat(s.ToLowerInvariant().Where(c=>!Char.IsWhiteSpace(c)));
        return "密码 登录 登入 验证码 密钥 口令 支付 付款 转账 银行卡 账单 身份证 病历 诊断 处方 无痕 隐私浏览 私聊 聊天记录 私信 收件箱 银行账户 密码管理 信用卡 会议中 共享屏幕 password passcode signin login verificationcode one-timecode privatekey api_key apikey secret bearer banking checkout payment incognito privatebrowsing inprivate inbox screensharing".Split(' ').Any(s.Contains);
    }
    static string Topic(string s) {
        s=s.ToLowerInvariant();
        string[] rules={
          "debug|traceback|syntaxerror|typeerror|exception:|build failed|test failed|编译失败|构建失败|报错信息",
          "code|func |import |let |const |function |return |class |=>|代码审查|提交更改",
          "design|auto layout|layers|opacity|typography|blend mode|画板|图层|不透明度|填充|描边|蒙版",
          "sheet|sum(|vlookup(|worksheet|pivot table|条件格式|数据透视|工作表|单元格|合并居中",
          "food|食谱|菜谱|食材|烤箱|美食|食用油|recipes|ingredients","game|游戏关卡|开始游戏|继续游戏|游戏设置|game over|level up",
          "route|directions|transit|路线|出发地|目的地|驾车|步行|换乘","music|播放列表|正在播放|歌词|专辑|playlist|lyrics|now playing",
          "video|subtitles|播放速度|倍速|弹幕|清晰度|播放进度|字幕","task|to do|in progress|backlog|待办|进行中|已完成|截止日期",
          "writing|word count|paragraph|正文|段落|字数|首行缩进|插入目录|修订","reading|chapter |abstract|references|阅读时长|上一章|下一章|摘要|参考文献|阅读进度",
          "animal|小猫|小狗|猫咪|kitten|puppy","nature|山川|森林|海岸|landscape|forest"};
        foreach(string r in rules) {
            string[] words=r.Split('|');
            if(words.Skip(1).Count(s.Contains)>=(words[0]=="code"?2:1)) return words[0];
        }
        return null;
    }
    // Closed set for local school dialogue. Never pass recognized words to the renderer.
    static string PageCue(string text) {
        string s=String.Concat(text.ToLowerInvariant().Where(c=>!Char.IsWhiteSpace(c)));
        if(s.Contains("直播间")||s.Contains("正在直播"))return "live";
        if(s.Contains("弹幕"))return "danmaku";
        if(s.Contains("小猫")||s.Contains("猫咪")||s.Contains("kitten"))return "kitten";
        if(s.Contains("小狗")||s.Contains("狗狗")||s.Contains("puppy"))return "puppy";
        if(s.Contains("图层")||s.Contains("layers"))return "layers";
        if(s.Contains("饼图")||s.Contains("piechart"))return "piechart";
        if(s.Contains("海岸")||s.Contains("沙滩"))return "beach";
        if(s.Contains("论坛广场")||s.Contains("今日话题"))return "plaza";
        return null;
    }
    static string focusLines;
    static string Read(Bitmap image) {
        int w=image.Width,h=image.Height;
        var data=image.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        byte[] pixels=new byte[4*w*h];
        try {Marshal.Copy(data.Scan0,pixels,0,pixels.Length);} finally {image.UnlockBits(data);}
        IBuffer buffer;
        using(var writer=new DataWriter()) {writer.WriteBytes(pixels);buffer=writer.DetachBuffer();}
        using(var frame=SoftwareBitmap.CreateCopyFromBuffer(buffer,BitmapPixelFormat.Bgra8,w,h,BitmapAlphaMode.Ignore)) {
            bool readEmpty=false;
            var ocr=OcrEngine.TryCreateFromUserProfileLanguages();
            for(int i=0;i<3;i++) {
                if(i==2) ocr=OcrEngine.TryCreateFromLanguage(new Windows.Globalization.Language("en-US"));
                if(ocr==null) continue;
                try {
                    var operation=ocr.RecognizeAsync(frame);
                    while(operation.Status==Windows.Foundation.AsyncStatus.Started) System.Threading.Thread.Sleep(10);
                    var result=operation.GetResults();
                    string s=result.Text;
                    // Preserve full text for the privacy gate. Rank only the
                    // document pane, excluding navigation, tabs and status bars.
                    var lines=new List<Tuple<double,double,string>>();
                    foreach(var line in result.Lines) {
                        if(line.Words.Count==0)continue;
                        var bounds=line.Words[line.Words.Count/2].BoundingRect;
                        if(h<680 || w<1600 && h<1100 || bounds.Y>h*.055 && bounds.Y<h*.955 &&
                           bounds.X>w*.13 && bounds.X<w*.94)lines.Add(Tuple.Create(bounds.Y,bounds.X,line.Text));
                    }
                    focusLines=String.Join("\n",lines.OrderBy(item=>item.Item1).ThenBy(item=>item.Item2).Select(item=>item.Item3));
                    if(!String.IsNullOrWhiteSpace(s))return s;
                    readEmpty=true;
                } catch { if(i==2 && !readEmpty) throw; }
            }
            // No text on the page is a valid result, including when the
            // optional English language pack isn't available.
            if(readEmpty)return "";
            throw new InvalidOperationException();
        }
    }
    static string ColorCue(Bitmap b,Rectangle r) {
        int[] counts=new int[5];
        for(int y=r.Top;y<r.Bottom;y+=5) for(int x=r.Left;x<r.Right;x+=5) {
            var c=b.GetPixel(x,y);
            if(c.GetSaturation()<.36 || c.GetBrightness()<.2) continue;
            var h=c.GetHue();
            counts[h<18||h>310?0:h<70?1:h<167?2:h<253?3:4]++;
        }
        return counts.Max()<20?null:new[]{"pink","gold","green","blue","purple"}[Array.IndexOf(counts,counts.Max())];
    }
    // Only identifiers from the embedded vocabulary may leave this process.
    // Prefer the current tab's title over navigation and recommendations.
    static string Page(string title,string body,string app="",bool anchored=false) {
        if(Private(title))return "skip";
        string text=String.Concat(body.ToLowerInvariant().Where(c=>!Char.IsWhiteSpace(c)));
        bool editor="codex code cursor antigravity windsurf devenv idea64 pycharm64".Split(' ').Contains(app);
        bool history=text.Contains("聊天记录");
        // A feature name in an editor is not sufficient to identify an inbox.
        // Only allow an explicit development context. All other privacy
        // checks (including titles and protected apps) still take precedence.
        if(Private(text)) {
            if(!editor || !history || Private(text.Replace("聊天记录","")) ||
                !("页面识别 窗口识别 文字识别 功能开发 测试用例 代码变更 查看变更 需求评审".Split(' ').Any(text.Contains)) ||
                "消息记录 搜索聊天记录 导出聊天记录 转发聊天记录".Split(' ').Any(text.Contains)) return "skip";
        }
        Dictionary<string,string[]> topics;
        using(var stream=typeof(Scene).Assembly.GetManifestResourceStream("topics"))
        using(var reader=new System.IO.StreamReader(stream))
            topics=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<Dictionary<string,string[]>>(reader.ReadToEnd());
        Func<string,string> compact=s=>String.Concat(s.ToLowerInvariant().Where(c=>!Char.IsWhiteSpace(c)));
        string heading=compact(title);
        var matches=new List<KeyValuePair<string,int>>();
        foreach(var item in topics) {
            int score=0;
            foreach(var term in item.Value.Skip(1)) {
                string word=compact(term);
                if(heading.Contains(word))score+=100;
                int pos=text.IndexOf(word,StringComparison.Ordinal);
                if(pos>=0) {
                    score+=1+(pos<260?2:0);
                    if(text.IndexOf(word,pos+word.Length,StringComparison.Ordinal)>=0)score+=3;
                }
            }
            if(anchored && item.Value.Skip(1).Select(compact).Distinct()
                .Count(word=>heading.Contains(word)||text.Contains(word))<2)continue;
            if(editor && score>0) {
                // A technical subject in the document outranks scattered
                // examples and persistent sidebar controls in an IDE.
                if(item.Key=="recognition")score+=30;
                else if(item.Key=="review" && !text.Contains("查看变更") && !text.Contains("代码评审"))continue;
                else if("tests compile exception merge pet deploy requirements layout".Split(' ').Contains(item.Key))score+=8;
            }
            if(score>0)matches.Add(new KeyValuePair<string,int>(item.Key,score));
        }
        var sorted=matches.OrderByDescending(m=>m.Value).ToList();
        if(history && (sorted.Count==0 || !"recognition tests compile exception merge pet deploy requirements review".Split(' ').Contains(sorted[0].Key)))return "skip";
        if(sorted.Count==0) {
            if(anchored)return "none";
            string general=Topic(body);
            return general==null?"none":general;
        }
        // A single sidebar link is weak evidence if the title already
        // identifies a subject. Avoid combining unrelated headlines.
        return String.Join(" ",sorted.Where(m=>m.Value>=Math.Min(100,sorted[0].Value)).Take(2).Select(m=>m.Key));
    }
    // All relations are computed locally. Only enum identifiers leave this process.
    static string Compact(string value){
        return String.Concat(value.Normalize(NormalizationForm.FormKC).ToLowerInvariant().Where(c=>!Char.IsWhiteSpace(c)));
    }
    static bool Meta(string value){
        return Regex.IsMatch(value,@"前台窗口|窗口识别|识别窗口|当前窗口|页面识别|自动闲聊|当前页面|聊天记录|关键词|聊窗口|看懂.{0,6}(窗口|页面)");
    }
    static string CompareCosts(string[] rows){
        // Only bind adjacent line items when a third amount checks as their total.
        string text=String.Join("\n",rows);
        if(!Regex.IsMatch(text,"合计|折算成本|总成本"))return "";
        var amounts=Regex.Matches(text,@"[¥￥]\d{1,8}(?:\.\d{1,6})?(?![\d.])").Cast<Match>().ToArray();
        if(amounts.Length!=3)return "";
        var prices=amounts.Select(m=>decimal.Parse(m.Value.Substring(1),System.Globalization.CultureInfo.InvariantCulture)).ToArray();
        if(prices[0]+prices[1]!=prices[2])return "";
        var tags=new List<string>{"subject.cost","action.calculate",prices[0]==prices[1]?"detail.costEqual":prices[0]>prices[1]?"detail.costHigher":"detail.costLower"};
        // Retain the billing context. Equal frame counts alone do not
        // distinguish API usage from the labour of drawing by hand.
        if(Regex.IsMatch(text,@"接口|api调用|token用量"))tags.Insert(1,"subject.request");
        else if(Regex.IsMatch(text,@"生图|生成图片|图片生成"))tags.Insert(1,"subject.art");
        var counts=Regex.Matches(text,@"(\d{1,3})格动作").Cast<Match>().ToArray();
        if(counts.Length==2){
            if(counts[0].Groups[1].Value==counts[1].Groups[1].Value)tags.Add("detail.sameFrames");
            if(Regex.IsMatch(text,@"小猫\n?\d+格动作.{0,70}人形\n?\d+格动作",RegexOptions.Singleline))tags.Add("detail.forms");
        }
        return String.Join(",",tags);
    }
    static string Evidence(string title,string text,string app) {
        using(var stream=typeof(Scene).Assembly.GetManifestResourceStream("evidence"))
        using(var reader=new System.IO.StreamReader(stream)) {
            var rules=new System.Web.Script.Serialization.JavaScriptSerializer()
                .Deserialize<Dictionary<string,Dictionary<string,string[]>>>(reader.ReadToEnd());
            var groups=new[]{"subject","action","issue","constraint","detail"};
            var rows=Regex.Split(text,@"[\r\n。！？?]+").Select(Compact)
                .Where(s=>s.Length>0).SelectMany(s=>Regex.Matches(s,".{1,180}").Cast<Match>().Select(m=>m.Value))
                .Take(200).ToArray();
            var patterns=rules.ToDictionary(g=>g.Key,g=>g.Value.Where(e=>e.Value[1].Length>0)
                 .ToDictionary(e=>e.Key,e=>new Regex(e.Value[1])));
            var hits=rows.Select(s=>groups.Select(g=>patterns[g].Where(e=>e.Value.IsMatch(s))
                .Select(e=>e.Key).ToArray()).ToArray()).ToArray();
            string[] ignore={"window","recognition","chat"};
            var subjects=hits.Select(h=>h[0].Except(ignore).ToArray()).ToArray();
            int best=0;
            string result="";
            for(int i=0;i<hits.Length;i++){
                if(subjects[i].Length==0)continue;
                var row=hits[i];
                foreach(string subject in subjects[i]){
                    // One anchor per candidate. Stop at unrelated subjects instead of
                    // mixing a request, sidebar, stack trace and prior reply.
                    var nearby=new List<int>{i};
                    foreach(int dir in new[]{-1,1})for(int d=1;d<=6;d++){
                        int j=i+dir*d;
                        if(j<0 || j>=hits.Length || Meta(rows[j]) ||
                           subjects[j].Length>0 && !subjects[j].Contains(subject))break;
                        if(d>1 && subject!="bug")break;
                        nearby.Add(j);
                    }
                    var details=nearby.SelectMany(j=>hits[j][4]).Distinct()
                        .Where(k=>rules["detail"][k][2].Split(' ').Contains(subject)).Take(3).ToArray();
                    var issues=nearby.SelectMany(j=>hits[j][2]).Distinct().OrderBy(k=>k=="broken"?1:0)
                        .Where(k=>!"loop drift skip invent".Split(' ').Contains(k)).Take(2).ToArray();
                    var actions=nearby.SelectMany(j=>hits[j][1]).Except(new[]{"extract","reproduce","switch"}).Take(1).ToArray();
                    var limits=row[3].Except(new[]{"handsOff","source","transcript"}).Take(1);
                    if(issues.Length>1)issues=issues.Where(key=>key!="broken").ToArray();
                    if(actions.Length+issues.Length+details.Length==0)continue;
                    if(Meta(rows[i]) && issues.Length+details.Length==0)continue;
                    var score=details.Length*10+issues.Length*6+actions.Length*3+
                        (row[2].Length>0?6:0)+(row[1].Length>0?3:0)+(patterns["subject"][subject].IsMatch(Compact(title))?5:0);
                    if(subject=="cost"){
                        var amounts=CompareCosts(rows.Skip(Math.Max(0,i-12)).Take(25).ToArray());
                        if(amounts.Length>0 && best<35){best=35;result=amounts;continue;}
                    }
                    if(score<best)continue;
                    best=score;
                    result=String.Join(",",new[]{"subject."+subject}.Concat(actions.Select(k=>"action."+k))
                        .Concat(issues.Select(k=>"issue."+k)).Concat(details.Select(k=>"detail."+k))
                        .Concat(limits.Select(k=>"constraint."+k)));
                }
            }
            return result;
        }
    }
    static string Describe(string title,string full,string focus,string app){
        string label=Page(title,full,app);
        if(label=="skip")return label;
        string tags=Evidence(title,focus,app);
        if(tags.Length==0){
            if(Meta(Compact(focus)) || label.Split(' ').Contains("recognition"))return "none";
            // A single navigation link or a generic title cannot start a chat.
            return Page(title,focus,app,true);
        }
        // "work" never stands alone, it requires grounded subject and action/issue.
        return "work|"+tags;
    }
    // A changing frame in a recognizable player is not a tab switch. The
    // indicator is kept locally with the window handle and caption digest.
    static bool IsPlayer(string caption,string text) {
        string title=Compact(caption),body=Compact(text);
        if(title.Contains("哔哩哔哩")||title.Contains("bilibili"))
            return Regex.IsMatch(body,@"bilibili\.com/video/|弹幕列表|发个友善|人正在看|弹幕设置|视频选集");
        if(title.Contains("youtube"))
            return Regex.IsMatch(body,@"youtube\.com/watch\?|youtube\.com/live/|autoplay|自动播放");
        return false;
    }
    // The desktop grant is separate from OCR-only "whole" and the front-window grants.
    // Return only a local digest on rechecks. Never capture additional frames in a dialogue.
    static bool Excluded(string name,string title) {
        return String.IsNullOrEmpty(name) || Private(title) ||
          "password wallet authenticator credential bank bitwarden keepass mail outlook wechat weixin qq whatsapp telegram slack zoom teams dingtalk lark discord signal anydesk mstsc systemsettings".Split(' ').Any(name.Contains);
    }
    static string Caption(IntPtr h) {
        var s=new StringBuilder(512);
        GetWindowText(h,s,512);
        return s.ToString();
    }
    static string ApplicationName(int pid) {
        try {using(var p=Process.GetProcessById(pid))return p.ProcessName.ToLowerInvariant();}
        catch {return "";}
    }
    static string DesktopMark(IntPtr h,string caption,Rectangle area) {
        return "desk:"+h.ToInt64().ToString("x")+"-"+caption.GetHashCode().ToString("x")+"-"+area.GetHashCode().ToString("x");
    }
    static string DesktopPhoto(string[] args) {
        int own=int.Parse(args[1]),pid;
        var pet=new Point(int.Parse(args[2]),int.Parse(args[3]));
        var area=Screen.FromPoint(pet).Bounds;
        IntPtr front=GetForegroundWindow();
        if(front==IntPtr.Zero||GetWindowThreadProcessId(front,out pid)==0||pid==own)return "skip";
        string caption=Caption(front),name=ApplicationName(pid);
        if(Excluded(name,caption)||name=="lockapp"||name=="logonui"||name=="consent")return "skip";
        string mark=DesktopMark(front,caption,area);
        if(args[4]=="@desktop-check")return mark;
        if(area.Width>8192||area.Height>8192||(long)area.Width*area.Height>24000000)return "large";
        var masks=new List<Rectangle>();
        var cover=new List<Rectangle>();
        bool unsafeNow=false;
        EnumWindows((h,arg)=>{
            int id,cloaked; Rect rc;
            if(!IsWindowVisible(h)||IsIconic(h)||!GetWindowRect(h,out rc)||
               (DwmGetWindowAttribute(h,14,out cloaked,4)==0&&cloaked!=0))return true;
            var r=Rectangle.Intersect(area,Rectangle.FromLTRB(rc.left,rc.top,rc.right,rc.bottom));
            if(r.IsEmpty||r.Width<=0||r.Height<=0)return true;
            GetWindowThreadProcessId(h,out id);
            if(id==own)return true;
            // A private window in the background must not mask an unrelated
            // opaque foreground window on top of it.
            string proc=ApplicationName(id);
            if(Excluded(proc,Caption(h))||proc=="shellexperiencehost"||proc=="searchhost"){
                if(h==front){unsafeNow=true;return false;}
                using(var visible=new Region(r))using(var identity=new System.Drawing.Drawing2D.Matrix()){
                    foreach(var top in cover)visible.Exclude(top);
                    foreach(var piece in visible.GetRegionScans(identity))masks.Add(Rectangle.Ceiling(piece));
                }
            }else if(h==front && (GetWindowLong(h,-20)&0x80020)==0 && proc!="explorer") {
                var inside=Rectangle.Inflate(r,-16,-16);
                if(inside.Width>0&&inside.Height>0)cover.Add(inside);
            }
            return true;
        },IntPtr.Zero);
        if(unsafeNow||front!=GetForegroundWindow()||Caption(front)!=caption)return "skip";
        for(int i=5;i+1<args.Length;i+=2)
            masks.Add(new Rectangle(int.Parse(args[i])-128,int.Parse(args[i+1])-230,256,315));
        masks.Add(new Rectangle(pet.X-108,pet.Y-128,216,208));
        using(var raw=new Bitmap(area.Width,area.Height)){
            using(var g=Graphics.FromImage(raw)){
                g.CopyFromScreen(area.Location,Point.Empty,area.Size);
                foreach(var r in masks)g.FillRectangle(Brushes.Gray,r.Left-area.Left,r.Top-area.Top,r.Width,r.Height);
            }
            if(front!=GetForegroundWindow()||Caption(front)!=caption)return "skip";
            double scale=Math.Min(1.0,Math.Min(4096,OcrEngine.MaxImageDimension)/(double)Math.Max(raw.Width,raw.Height));
            string text;
            using(var b=new Bitmap(raw,(int)(area.Width*scale),(int)(area.Height*scale))){
                try {text=Read(b);}catch{return "ocr";}
            }
            if(Private(text))return "private";
            var result=Photo(raw,caption,text,mark,true);
            if(front!=GetForegroundWindow()||Caption(front)!=caption)return "skip";
            return result;
        }
    }
    static string Photo(Bitmap raw,string caption,string text,string mark,bool desktop=false) {
        if(Private(text)||Private(caption)||raw.Width>8192||raw.Height>8192||raw.Width*raw.Height>24000000)return "skip";
        using(var stream=new System.IO.MemoryStream()){
            raw.Save(stream,ImageFormat.Png);
            if(desktop && stream.Length>8388608){
                stream.SetLength(0);stream.Position=0;
                raw.Save(stream,ImageFormat.Jpeg);
            }
            if(stream.Length>8388608)return "large";
            return (IsPlayer(caption,text)?"player:":"")+mark+" "+Convert.ToBase64String(stream.ToArray());
        }
    }
    static string Inspect(string[] args) {
        if(args[0]=="test") {
            using(var b=new Bitmap(650,130)) using(var g=Graphics.FromImage(b)) using(var f=new Font("Arial",42)) {
                g.Clear(Color.White);
                string sample=args.Length>1&&args[1]=="coffee"?"COFFEE":args.Length>1&&args[1]=="guitar"?"GUITAR":"BUILD FAILED";
                g.DrawString(sample,f,Brushes.Black,10,10);
                if(!Private("验 证 码")||!Private("Sign In")||Topic("function test() { return x }")!="code") return "failure";
                if(PageCue("正在直播 弹幕")!="live"||PageCue("小 猫")!="kitten"||PageCue("hello")!=null)return "failure";
                if(Page("猫咪的日常 - 视频","直播间 弹幕")!="kitten"||Page("登录","饼图")!="skip"||
                    Page("图层","验 证 码")!="skip"||Page("","zzzz")!="none")return "failure";
                if(Page("Codex","把聊天记录贴出来，验证前台窗口识别。咖啡，吉他。","codex")!="recognition" ||
                   Page("聊天记录","验证页面识别","codex")!="skip" || Page("工作","聊天记录 页面识别","chrome")!="skip" ||
                   Page("编辑器","导出聊天记录 页面识别","code")!="skip" ||
                   Page("Codex","聊天记录 收件箱 页面识别","codex")!="skip" ||
                   Page("Codex","聊天记录 页面识别 API_KEY","codex")!="skip" ||
                   Page("Codex","聊天记录","codex")!="skip")return "failure";
                string sheet=Describe("表格","用VLOOKUP查找订单显示#N/A","用VLOOKUP查找订单显示#N/A","excel");
                if(!sheet.Contains("subject.formula")||!sheet.Contains("issue.missing")||!sheet.Contains("action.lookup")||
                   Describe("单元测试","登录 验证码","修复构建失败","code")!="skip"||
                   Evidence("","咖啡、吉他、参考图","code")!=""||
                   Evidence("","优化她们的自动闲聊，别抓着一个关键词来回绕","codex")!="")return "failure";
                if(Describe("浏览器","首页 电影","首页 电影","chrome")!="none"||
                   Describe("首页","电影 票房","电影 票房","chrome")!="film")return "failure";
                string error=Evidence("","TypeError: Object has been destroyed\nat Timeout._onTimeout","electron");
                if(!error.Contains("issue.destroyed") || !error.Contains("detail.timer") || error.Contains("issue.timeout") ||
                   Describe("","前台窗口识别，自动闲聊","前台窗口识别，自动闲聊","codex")!="none" ||
                   !sheet.Contains("detail.vlookup")||!Evidence("","XLOOKUP #REF!","excel").Contains("issue.reference")||
                   !Evidence("","检测到正在玩游戏，桌宠自动隐藏，没有新消息","codex").Contains("detail.game")||
                   !CompareCosts(new[]{"接口调用","总成本","¥1","¥3","¥4"}).Contains("subject.request")||
                   !CompareCosts(new[]{"总成本","¥1","¥3","¥4"}).Contains("detail.costLower")||
                   CompareCosts(new[]{"合计","¥3","¥1","¥7"})!="")return "failure";
                string body=Read(b);
                if(!IsPlayer("海边的小猫_哔哩哔哩_bilibili","弹 幕 列 表")||
                   !IsPlayer("Sea - YouTube","youtube.com/watch?v=1")||
                   IsPlayer("文档","弹幕列表")||IsPlayer("哔哩哔哩","首页推荐")||
                   Photo(b,"测试_哔哩哔哩","弹幕列表 验证码","fixture")!="skip"||
                   !Photo(b,"测试_哔哩哔哩","弹幕列表","fixture").StartsWith("player:fixture iVBOR"))return "failure";
                if(Photo(b,"表格","验 证 码","fixture")!="skip" || Photo(b,"InPrivate",body,"fixture")!="skip" ||
                   !Photo(b,"演示","", "fixture").StartsWith("fixture iVBOR") ||
                   !Photo(b,"演示",body,"fixture").StartsWith("fixture iVBOR"))return "failure";
                if(!Excluded("wechat","")||!Excluded("chrome","登录")||Excluded("chrome","公共页面")||
                   !DesktopMark(new IntPtr(24),"演示",new Rectangle(0,0,2560,1440)).StartsWith("desk:")||
                   Photo(b,"演示","验 证 码","desk:test",true)!="skip"||
                   !Photo(b,"演示",body,"desk:test",true).StartsWith("desk:test iVBOR"))return "failure";
                if(args.Length>1)return Page("",body);
                return Topic(body)=="debug" && Page("",body)=="compile"?"ok":"ocr";
            }
        }
        bool photo=args[0]=="photo";
        if(photo && args.Length>=5 && (args[4]=="@desktop"||args[4]=="@desktop-check"))return DesktopPhoto(args);
        bool page=photo||args[0]=="page", whole=args[0]=="whole";
        IntPtr front=page?GetForegroundWindow():IntPtr.Zero;
        string caption="",foregroundApp="";
        if(page&&front==IntPtr.Zero)return "skip";
        int own=int.Parse(args[1]);
        var pet=new Point(int.Parse(args[2]),int.Parse(args[3]));
        var area=Screen.FromPoint(pet).Bounds;
        var masks=new List<Rectangle>();
        var occluders=new List<Rectangle>();
        var friend=Rectangle.Empty;
        bool found=false,blocked=false;
        int large=0;
        EnumWindows((h,arg)=>{
            int pid,cloaked; Rect rc;
            GetWindowThreadProcessId(h,out pid);
            if(!IsWindowVisible(h)||IsIconic(h)|| !GetWindowRect(h,out rc) ||
               (DwmGetWindowAttribute(h,14,out cloaked,4)==0&&cloaked!=0)) return true;
            var r=Rectangle.Intersect(area,Rectangle.FromLTRB(rc.left,rc.top,rc.right,rc.bottom));
            if(r.Width<25 || r.Height<25) return true;
            if(own==pid)return true;
            if(page && h!=front) {masks.Add(r);return true;}
            var title=new StringBuilder(512);
            GetWindowText(h,title,512);
            string name="";
            try {using(var p=Process.GetProcessById(pid)) name=p.ProcessName.ToLowerInvariant();} catch {}
            bool skip=Excluded(name,title.ToString());
            if(skip) {
                if(!whole&&!found) {blocked=true;return false;}
                masks.Add(r);
            }
            if(page){
                if(photo && (args.Length<5 || args[4]!="*" && !args[4].Split(',').Contains(name)))return false;
                caption=title.ToString();
                foregroundApp=name;
                if(caption.Length==0 || name=="explorer" || name=="shellexperiencehost" ||
                   name=="searchhost" || name=="lockapp")return false;
                area=r;found=true;return false;
            }
            bool floating=(GetWindowLong(h,-20)&8)!=0;
            if(!whole && (floating||title.Length==0)) {masks.Add(r);return true;}
            if(!whole) {area=r;found=true;return false;}
            if(!skip&&floating&&friend.IsEmpty&&r.Width>=48&&r.Height>=48&&r.Width<410&&r.Height<410&&
                !r.Contains(pet)&&!occluders.Any(o=>o.Contains(new Point(r.Left+r.Width/2,r.Top+r.Height/2)))) friend=r;
            if(r.Width>area.Width*.32 && r.Width<area.Width*.78 && r.Height>area.Height*.5) large++;
            occluders.Add(r);
            return true;
        },IntPtr.Zero);
        if(blocked||(!whole&&!found)) return "skip";
        using(var raw=new Bitmap(area.Width,area.Height)) {
            using(var g=Graphics.FromImage(raw)) {
                if(page && GetForegroundWindow()!=front)return "skip";
                g.CopyFromScreen(area.Location,Point.Empty,area.Size);
                if(page)for(int i=photo?5:4;i+1<args.Length;i+=2)
                    masks.Add(new Rectangle(int.Parse(args[i])-128,int.Parse(args[i+1])-230,256,315));
                masks.Add(new Rectangle(pet.X-108,pet.Y-128,216,208));
                foreach(var mask in masks) g.FillRectangle(Brushes.Gray,mask.Left-area.Left,mask.Top-area.Top,mask.Width,mask.Height);
            }
            double k=Math.Min(page?2:1,Math.Min(page?2880:2200,OcrEngine.MaxImageDimension)/(double)Math.Max(area.Width,area.Height));
            using(var b=new Bitmap(raw,(int)(area.Width*k),(int)(area.Height*k))) {
                string s;
                try {s=Read(b);} catch {return "ocr";}
                if(!page && Private(s)) return "skip";
                if(page) {
                    var current=new StringBuilder(512);
                    GetWindowText(front,current,512);
                    if(GetForegroundWindow()!=front || current.ToString()!=caption)return "skip";
                    if(photo){
                        var encoded=Photo(raw,caption,s,front.ToInt64().ToString("x")+"-"+caption.GetHashCode().ToString("x"));
                        GetWindowText(front,current,512);
                        if(GetForegroundWindow()!=front || current.ToString()!=caption)return "skip";
                        return encoded;
                    }
                    if(s.Length==0)return "none";
                    string labels=Describe(caption,s,focusLines,foregroundApp);
                    if(labels=="none"||labels=="skip")return labels;
                    // In-memory change detector only. Never sent with the topic.
                    return labels+" #"+front.ToInt64().ToString("x")+"-"+caption.GetHashCode().ToString("x");
                }
                var tags=new List<string>();
                string topic=Topic(s);
                if(!friend.IsEmpty) {
                    int dx=friend.Left+friend.Width/2-pet.X,dy=friend.Top+friend.Height/2-pet.Y;
                    friend.Offset(-area.Left,-area.Top);
                    string color=ColorCue(raw,friend);
                    if(color!=null) {
                        tags.Add("companion");tags.Add(color);
                        if(Math.Abs(dx)>32)tags.Add(dx>0?"right":"left");
                        if(Math.Abs(dy)>32)tags.Add(dy>0?"below":"above");
                        if(Math.Abs(dx)+Math.Abs(dy)<350)tags.Add("near");
                    }
                }
                string cue=PageCue(s);
                if(topic==null && cue!=null) {
                    switch(cue) {
                        case "live": case "danmaku": topic="video"; break;
                        case "kitten": case "puppy": topic="animal"; break;
                        case "beach": topic="nature"; break;
                        case "plaza": topic="reading"; break;
                        case "layers": topic="design"; break;
                        case "piechart": topic="sheet"; break;
                    }
                }
                if(topic!=null) tags.Add(topic);
                if(cue!=null) tags.Add("local-"+cue);
                if(!whole&&tags.Count==0)return "none";
                if(tags.Count==0)tags.Add("desktop");
                if(large>=2)tags.Add("split");
                double light=0,sat=0; int n=0;
                for(int y=0;y<b.Height;y+=24)for(int x=0;x<b.Width;x+=24){
                    var c=b.GetPixel(x,y);light+=c.GetBrightness();sat+=c.GetSaturation();n++;
                }
                if(light/n>.69)tags.Add("bright");else if(light/n<.32)tags.Add("dark");
                if(sat/n>.42)tags.Add("colorful");
                return String.Join(" ",tags.Take(8));
            }
        }
    }
    [STAThread] static void Main(string[] args) {
        try {SetProcessDpiAwarenessContext(new IntPtr(-4));Console.WriteLine(Inspect(args));}
        catch {Console.WriteLine("capture");}
    }
}
