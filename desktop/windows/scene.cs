// Local, single-shot Windows OCR. stdout is limited to fixed labels.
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
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

class Scene {
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int left,top,right,bottom; }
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
        return "密码 登录 登入 验证码 密钥 口令 支付 付款 转账 银行卡 账单 身份证 病历 诊断 处方 无痕 隐私浏览 私聊 收件箱 会议中 共享屏幕 password passcode signin login verificationcode one-timecode privatekey api_key apikey secret bearer banking checkout payment incognito privatebrowsing inprivate inbox screensharing".Split(' ').Any(s.Contains);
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
    static string Read(Bitmap image) {
        int w=image.Width,h=image.Height;
        var data=image.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        byte[] pixels=new byte[4*w*h];
        try {Marshal.Copy(data.Scan0,pixels,0,pixels.Length);} finally {image.UnlockBits(data);}
        IBuffer buffer;
        using(var writer=new DataWriter()) {writer.WriteBytes(pixels);buffer=writer.DetachBuffer();}
        using(var frame=SoftwareBitmap.CreateCopyFromBuffer(buffer,BitmapPixelFormat.Bgra8,w,h,BitmapAlphaMode.Ignore)) {
            var ocr=OcrEngine.TryCreateFromUserProfileLanguages();
            for(int i=0;i<3;i++) {
                if(i==2) ocr=OcrEngine.TryCreateFromLanguage(new Windows.Globalization.Language("en-US"));
                if(ocr==null) continue;
                try {
                    var operation=ocr.RecognizeAsync(frame);
                    while(operation.Status==Windows.Foundation.AsyncStatus.Started) System.Threading.Thread.Sleep(10);
                    string s=operation.GetResults().Text;
                    if(s.Length>0 || i==2) return s;
                } catch { if(i==2) throw; }
            }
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
    static string Inspect(string[] args) {
        if(args[0]=="test") {
            using(var b=new Bitmap(650,130)) using(var g=Graphics.FromImage(b)) using(var f=new Font("Arial",42)) {
                g.Clear(Color.White);
                g.DrawString("BUILD FAILED",f,Brushes.Black,10,10);
                if(!Private("验 证 码")||!Private("Sign In")||Topic("function test() { return x }")!="code") return "failure";
                if(PageCue("正在直播 弹幕")!="live"||PageCue("小 猫")!="kitten"||PageCue("hello")!=null)return "failure";
                return Topic(Read(b))=="debug"?"ok":"ocr";
            }
        }
        bool whole=args[0]=="whole";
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
            if(own==pid || !IsWindowVisible(h)||IsIconic(h)|| !GetWindowRect(h,out rc) ||
               (DwmGetWindowAttribute(h,14,out cloaked,4)==0&&cloaked!=0)) return true;
            var r=Rectangle.Intersect(area,Rectangle.FromLTRB(rc.left,rc.top,rc.right,rc.bottom));
            if(r.Width<25 || r.Height<25) return true;
            var title=new StringBuilder(512);
            GetWindowText(h,title,512);
            string name="";
            try {using(var p=Process.GetProcessById(pid)) name=p.ProcessName.ToLowerInvariant();} catch {}
            bool skip=name=="" || Private(title.ToString()) ||
              "password wallet authenticator credential bank bitwarden keepass mail outlook wechat weixin qq whatsapp telegram slack zoom teams dingtalk lark discord signal anydesk mstsc systemsettings".Split(' ').Any(name.Contains);
            if(skip) {
                if(!whole&&!found) {blocked=true;return false;}
                masks.Add(r);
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
                g.CopyFromScreen(area.Location,Point.Empty,area.Size);
                masks.Add(new Rectangle(pet.X-108,pet.Y-128,216,208));
                foreach(var mask in masks) g.FillRectangle(Brushes.Gray,mask.Left-area.Left,mask.Top-area.Top,mask.Width,mask.Height);
            }
            double k=Math.Min(1,Math.Min(2200,OcrEngine.MaxImageDimension)/(double)Math.Max(area.Width,area.Height));
            using(var b=new Bitmap(raw,(int)(area.Width*k),(int)(area.Height*k))) {
                string s;
                try {s=Read(b);} catch {return "ocr";}
                if(Private(s)) return "skip";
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
