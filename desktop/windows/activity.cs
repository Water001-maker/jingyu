// Only the foreground window is inspected. No screenshots, window titles,
// input hooks or process inventory. Output is one of four fixed categories.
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
    static readonly HashSet<string> games = new HashSet<string>(
      "deltaforce deltaforceclient-win64-shipping deltaforceclient deltaforceclient-win64-test dfm dfmclient-win64-shipping tgame tgame-win64-shipping valorant-win64-shipping valorant cs2 csgo dota2 r5apex r5apex_dx12 overwatch tslgame rainbow6 rainbow6_dx11 rainbow6_vulkan fortniteclient-win64-shipping gta5 gta5_enhanced rdr2 eldenring cyberpunk2077 blackmythwukong b1-win64-shipping yuanshen genshinimpact starrail zenlesszonezero narakabladepoint naraka wow wowclassic war3 warcraft3 destiny2 cod cod22 bf2042 robloxplayerbeta minecraft.windows javaw_minecraft helldivers2 palworld-win64-shipping ffxiv_dx11 warframe.x64 rocketleague deadbydaylight-win64-shipping monsterhunterwilds".Split(' '),StringComparer.OrdinalIgnoreCase);
    static readonly HashSet<string> video = new HashSet<string>(
      "chrome msedge firefox brave opera arc vivaldi browser 360chrome 360se qqbrowser bilibili bilibilidesktop 哔哩哔哩 vlc potplayermini64 potplayermini mpv wmplayer mediaplayer mpc-hc64 mpc-be64 douyin 抖音 huya douyu qqlive iqiyi youku obs64 obs32 livehime bilibililive douyulive huyaLive qqmusic cloudmusic".Split(' '),StringComparer.OrdinalIgnoreCase);
    static readonly HashSet<string> office = new HashSet<string>(
      "winword excel powerpnt onenote wps et wpp notepad code devenv photoshop premiere illustrator acrobat acrord32 explorer applicationframehost blender figma wechat weixin teams zoom dingtalk".Split(' '),StringComparer.OrdinalIgnoreCase);
    static string Classify(string name,string cls,string path,bool direct3D) {
        name=name.ToLowerInvariant();
        if(games.Contains(name)||name=="league of legends"||name=="league of legends (tm) client")return "game";
        if(video.Contains(name))return "media";
        if(office.Contains(name))return "office";
        if(cls=="UnityWndClass"||cls=="UnrealWindow"||cls=="Valve001"||cls=="SDL_app"||
            (name=="javaw"&&(cls=="GLFW30"||cls=="LWJGL"))||
            name.EndsWith("-win64-shipping")||name.EndsWith("-win64-shipping-eac")||
            path.IndexOf(@"\steamapps\common\",StringComparison.OrdinalIgnoreCase)>=0||
            path.IndexOf(@"\XboxGames\",StringComparison.OrdinalIgnoreCase)>=0||direct3D)return "game";
        return "normal";
    }
    static string Sample(int owner) {
        var h=GetForegroundWindow();
        int pid,state;
        if(h==IntPtr.Zero||GetWindowThreadProcessId(h,out pid)==0)return null;
        if(pid==owner)return null;
        var cls=new StringBuilder(120); GetClassName(h,cls,cls.Capacity);
        bool d3d=SHQueryUserNotificationState(out state)==0&&state==3;
        string name="",path="";
        try {
            using(var p=Process.GetProcessById(pid)){
                name=p.ProcessName;
                if(games.Contains(name)||video.Contains(name)||office.Contains(name))
                    return Classify(name,cls.ToString(),"",d3d);
                if(pid!=previous){
                    previous=pid;
                    previousPath="";
                    try {previousPath=p.MainModule.FileName;} catch {}
                }
                path=previousPath;
            }
        } catch {}
        return Classify(name,cls.ToString(),path,d3d);
    }
    static int previous;
    static string previousPath="";
    static int Main(string[] args) {
        if(args.Length==0)return 1;
        if(args[0]=="test"){
            if(Classify("chrome","","",true)!="media"||Classify("Bilibili","","",true)!="media"||
               Classify("obs64","","",true)!="media"||Classify("POWERPNT","","",true)!="office"||
               Classify("DeltaForceClient-Win64-Shipping","","",false)!="game"||
               Classify("unknown","UnityWndClass","",false)!="game"||
               Classify("unknown","",@"C:\steamapps\common\game\a.exe",false)!="game"||
               Classify("unknown","","",true)!="game"||Classify("unknown","","",false)!="normal")return 1;
            Console.WriteLine("ok");return 0;
        }
        Console.InputEncoding=new UTF8Encoding(false);
        string extra=Console.ReadLine();
        if(extra!=null)foreach(string game in extra.Split('|'))if(game.Length>0)games.Add(game);
        using(var parent=Process.GetProcessById(int.Parse(args[0]))){
            string last="";
            while(!parent.HasExited){
                string value=null;
                try{value=Sample(parent.Id);}catch{}
                if(value!=null&&value!=last){
                    try{Console.WriteLine(value);Console.Out.Flush();}catch(IOException){break;}
                    last=value;
                }
                Thread.Sleep(450);
            }
        }
        return 0;
    }
}
