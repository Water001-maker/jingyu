// Check the foreground window and whether the desktop covers it. No screenshots, window titles,
// input hooks or process inventory. Only a category and an optional fixed tag leave this process.
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Threading;

class Activity {
    [DllImport("user32")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder name,int count);
    [DllImport("shell32")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("dwmapi")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out int value,int size);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int left,top,right,bottom; }
    [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int size; public Rect bounds,work; public int flags; }
    [StructLayout(LayoutKind.Sequential)] struct Point { public int x,y; }
    [DllImport("user32")] static extern bool GetWindowRect(IntPtr h,out Rect rect);
    [DllImport("user32")] static extern IntPtr MonitorFromWindow(IntPtr h,int flags);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
    [DllImport("user32")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
    [DllImport("user32",EntryPoint="GetWindowLongW")] static extern int GetWindowLong(IntPtr h,int index);
    [StructLayout(LayoutKind.Sequential)] struct GuiInfo {
        public int size,flags;
        public IntPtr active,focus,capture,menuOwner,moveSize,caret;
        public Rect caretRect;
    }
    [DllImport("user32")] static extern bool GetGUIThreadInfo(uint thread,ref GuiInfo info);
    static string WindowClass(IntPtr h) {
        var cls=new StringBuilder(120);
        GetClassName(h,cls,cls.Capacity);
        return cls.ToString();
    }
    static bool Desktop(string cls) {
        return cls=="Progman" || cls=="WorkerW" || cls=="Shell_TrayWnd" || cls=="Shell_SecondaryTrayWnd";
    }
    static bool CoversMonitor(Rect r,Rect bounds) {
        return r.left<=bounds.left && r.right>=bounds.right && r.top<=bounds.top && r.bottom>=bounds.bottom;
    }
    static bool Visible(IntPtr h){
        int cloak;
        return IsWindowVisible(h) && !IsIconic(h) &&
            (DwmGetWindowAttribute(h,14,out cloak,sizeof(int))!=0 || cloak==0);
    }
    static bool OtherApp(IntPtr w,int game,int owner){
        int pid;
        if(w==IntPtr.Zero || GetWindowThreadProcessId(w,out pid)==0 || pid==game || pid==owner)return false;
        if(!Visible(w))return false;
        if(Desktop(WindowClass(w)))return true;
        // A recording HUD, click-through layer or floating tool isn't a task switch.
        const int ignore=0x08000000|0x80|0x20; // NOACTIVATE, TOOLWINDOW, TRANSPARENT
        return (GetWindowLong(w,-20)&ignore)==0;
    }
    // Sample only the part of the game on this monitor. A stale foreground
    // handle can remain visible and unminimized under an ordinary application.
    static bool Covered(int pid,int owner,Rect game,Rect bounds){
        int left=Math.Max(game.left,bounds.left), top=Math.Max(game.top,bounds.top);
        int width=Math.Min(game.right,bounds.right)-left, height=Math.Min(game.bottom,bounds.bottom)-top;
        if(width<=0 || height<=0)return true;
        int covered=0;
        for(int i=0;i<5;i++){
            int x=i==0?50:(i%2==1?20:80),y=i==0?50:(i<=2?25:75);
            var point=new Point{x=left+width*x/100,y=top+height*y/100};
            var root=GetAncestor(WindowFromPoint(point),2);
            if(OtherApp(root,pid,owner) && (Desktop(WindowClass(root)) || (GetWindowLong(root,-20)&8)==0)){
                if(++covered>=3)return true;
            }
            if(covered+4-i<3)break;
        }
        return false;
    }
    // Consult the active input queue without attaching to it. Never treat
    // a child control inside the game as a new foreground application.
    internal static IntPtr ResolveForeground(IntPtr foreground,IntPtr active,IntPtr focus,int owner){
        int game;
        if(foreground==IntPtr.Zero||GetWindowThreadProcessId(foreground,out game)==0)return foreground;
        if(active!=foreground && OtherApp(active,game,owner) &&
           (focus==IntPtr.Zero || GetAncestor(focus,2)==active))return active;
        return foreground;
    }
    static IntPtr Foreground(int owner){
        var h=GetForegroundWindow();
        var gui=new GuiInfo{size=Marshal.SizeOf(typeof(GuiInfo))};
        return GetGUIThreadInfo(0,ref gui)?ResolveForeground(h,gui.active,gui.focus,owner):h;
    }
    static readonly HashSet<string> games = new HashSet<string>(
      "deltaforce deltaforceclient-win64-shipping deltaforceclient deltaforceclient-win64-test dfm dfmclient-win64-shipping tgame tgame-win64-shipping valorant-win64-shipping valorant cs2 csgo dota2 r5apex r5apex_dx12 overwatch tslgame rainbow6 rainbow6_dx11 rainbow6_vulkan fortniteclient-win64-shipping gta5 gta5_enhanced rdr2 eldenring cyberpunk2077 blackmythwukong b1-win64-shipping yuanshen genshinimpact starrail zenlesszonezero narakabladepoint naraka wow wowclassic war3 warcraft3 destiny2 cod cod22 bf2042 robloxplayerbeta minecraft.windows javaw_minecraft helldivers2 palworld-win64-shipping ffxiv_dx11 warframe.x64 rocketleague deadbydaylight-win64-shipping monsterhunterwilds".Split(' '),StringComparer.OrdinalIgnoreCase);
    static readonly HashSet<string> video = new HashSet<string>(
      "chrome msedge firefox brave opera arc vivaldi browser 360chrome 360se qqbrowser bilibili bilibilidesktop 哔哩哔哩 vlc potplayermini64 potplayermini mpv wmplayer mediaplayer mpc-hc64 mpc-be64 douyin 抖音 huya douyu qqlive iqiyi youku obs64 obs32 livehime bilibililive douyulive huyaLive qqmusic cloudmusic".Split(' '),StringComparer.OrdinalIgnoreCase);
    static readonly HashSet<string> office = new HashSet<string>(
      "winword excel powerpnt onenote wps et wpp notepad code devenv photoshop premiere illustrator acrobat acrord32 explorer applicationframehost blender figma wechat weixin teams zoom dingtalk".Split(' '),StringComparer.OrdinalIgnoreCase);
    static string Classify(string name,string cls,string path,bool direct3D,bool fullscreen) {
        if(Desktop(cls))return "normal";
        name=name.ToLowerInvariant();
        if(games.Contains(name)||name=="league of legends"||name=="league of legends (tm) client")return "game";
        if(video.Contains(name))return "media";
        if(office.Contains(name))return "office";
        if(cls.StartsWith("Chrome_WidgetWin_") || name=="leagueclientux" || name=="wegame")return "normal";
        if(cls=="UnityWndClass"||cls=="UnrealWindow"||cls=="Valve001"||cls=="SDL_app"||
            (name=="javaw"&&(cls=="GLFW30"||cls=="LWJGL"))||
            name.EndsWith("-win64-shipping")||name.EndsWith("-win64-shipping-eac")||
            path.IndexOf(@"\steamapps\common\",StringComparison.OrdinalIgnoreCase)>=0||
            path.IndexOf(@"\XboxGames\",StringComparison.OrdinalIgnoreCase)>=0||
            (direct3D && fullscreen))return "game";
        return "normal";
    }
    internal static string SampleWindow(IntPtr h,int owner) {
        int pid,state;
        if(h==IntPtr.Zero||GetWindowThreadProcessId(h,out pid)==0)return null;
        var cls=WindowClass(h);
        if(pid==owner || Desktop(cls))return "normal";
        // Win+D, minimising, and switching virtual desktops can leave an old HWND in front.
        if(!Visible(h))return "normal";
        Rect rect;
        var monitor=MonitorFromWindow(h,0);
        if(monitor==IntPtr.Zero || !GetWindowRect(h,out rect) ||
           rect.right<=rect.left || rect.bottom<=rect.top)return "normal";
        // Notification state is global. A background game must not turn any window into a game.
        var info=new MonitorInfo { size=Marshal.SizeOf(typeof(MonitorInfo)) };
        bool d3d=SHQueryUserNotificationState(out state)==0 && state==3;
        bool hasBounds=GetMonitorInfo(monitor,ref info);
        bool fullscreen=d3d && hasBounds && CoversMonitor(rect,info.bounds);
        string name="",path="";
        try {
            using(var p=Process.GetProcessById(pid)){
                name=p.ProcessName;
                if(!games.Contains(name) && !video.Contains(name) && !office.Contains(name)){
                    if(pid!=previous){
                        previous=pid;
                        previousPath="";
                        try {previousPath=p.MainModule.FileName;} catch {}
                    }
                    path=previousPath;
                }
            }
        } catch {}
        var result=Classify(name,cls,path,d3d,fullscreen);
        if(result=="game" && hasBounds && Covered(pid,owner,rect,info.bounds))return "normal";
        detail=ActivityTag(name,result);
        return result;
    }
    static string detail="";
    static string ActivityTag(string name,string category){
        name=name.ToLowerInvariant();
        if(category=="game"){
            if(name=="league of legends"||name=="league of legends (tm) client")return "lol";
            if(name=="deltaforce"||name.StartsWith("deltaforceclient")||name.StartsWith("dfmclient")||name=="dfm")return "delta";
            if(name=="cs2")return "cs";
            if(name=="dota2")return "dota";
            if(name=="valorant-win64-shipping"||name=="valorant")return "valorant";
            return "game";
        }
        if(name=="excel"||name=="et")return "sheet";
        if(name=="powerpnt"||name=="wpp")return "slides";
        if(name=="code"||name=="devenv")return "code";
        if(name=="photoshop"||name=="illustrator")return "art";
        if(category=="media")return "media";
        if(name=="winword"||name=="wps")return "office";
        return "";
    }
    static int previous;
    static string previousPath="";
    // Ignore a short focus handoff, but don't keep the previous game state indefinitely.
    static string StableSample(string value,ref int missing) {
        if(value!=null){missing=0;return value;}
        return ++missing>=3 ? "normal" : null;
    }
    static int Main(string[] args) {
        if(args.Length==0)return 1;
        if(args[0]=="test"){
            int gaps=0;
            if(Classify("LeagueClientUx","RCLIENT","",true,true)!="normal"||
               Classify("unknown","Chrome_WidgetWin_1","",true,true)!="normal"||
               ActivityTag("DeltaForceClient-Win64-Shipping","game")!="delta"||
               ActivityTag("League of Legends","game")!="lol"||
               ActivityTag("EXCEL","office")!="sheet"||
               ActivityTag("SomePrivateFile","normal")!=""||
               Classify("chrome","","",true,true)!="media"||Classify("Bilibili","","",true,true)!="media"||
               Classify("obs64","","",true,true)!="media"||Classify("POWERPNT","","",true,true)!="office"||
               Classify("DeltaForceClient-Win64-Shipping","UnrealWindow","",false,false)!="game"||
               Classify("unknown","UnityWndClass","",false,false)!="game"||
               Classify("unknown","",@"C:\steamapps\common\game\a.exe",false,false)!="game"||
               Classify("unknown","","",true,true)!="game"||Classify("unknown","","",false,true)!="normal"||
               Classify("unknown","","",true,false)!="normal"||Classify("","WorkerW","",true,true)!="normal"||
               Classify("explorer","Progman","",true,true)!="normal"||
               StableSample(null,ref gaps)!=null||StableSample("game",ref gaps)!="game"||
               StableSample(null,ref gaps)!=null||StableSample(null,ref gaps)!=null||
               StableSample(null,ref gaps)!="normal")return 1;
            Console.WriteLine("ok");return 0;
        }
        Console.InputEncoding=new UTF8Encoding(false);
        string extra=Console.ReadLine();
        if(extra!=null)foreach(string game in extra.Split('|'))if(game.Length>0)games.Add(game);
        using(var parent=Process.GetProcessById(int.Parse(args[0]))){
            string last="";
            int missing=0;
            while(!parent.HasExited){
                string value=null;
                detail="";
                try{value=SampleWindow(Foreground(parent.Id),parent.Id);}catch{}
                value=StableSample(value,ref missing);
                if(value!=null&&detail!=""&&args.Length>1&&args[1]=="tags")value+="|"+detail;
                if(value!=null&&value!=last){
                    try{Console.WriteLine(value);Console.Out.Flush();}catch(IOException){break;}
                    last=value;
                }
                Thread.Sleep(100);
            }
        }
        return 0;
    }
}
