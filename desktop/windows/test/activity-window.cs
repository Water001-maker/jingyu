// Run on a private, non-interactive desktop. Never activate it or touch user windows.
using System;
using System.Runtime.InteropServices;
using System.Diagnostics;
using System.IO;

class WindowTest {
    [DllImport("user32", CharSet=CharSet.Unicode)]
    static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,int access,IntPtr attributes);
    [DllImport("user32")] static extern bool SetThreadDesktop(IntPtr desktop);
    [DllImport("user32", CharSet=CharSet.Unicode)]
    static extern IntPtr CreateWindowEx(int ex,string cls,string title,uint style,int x,int y,int width,int height,
        IntPtr parent,IntPtr menu,IntPtr instance,IntPtr data);
    [DllImport("user32")] static extern bool ShowWindow(IntPtr h,int command);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] static extern bool DestroyWindow(IntPtr h);

    static void Expect(IntPtr h,string expected) {
        var actual=Activity.SampleWindow(h,0);
        if(actual!=expected)throw new InvalidOperationException("expected "+expected+", received "+actual);
        Console.WriteLine(actual);
    }
    [DllImport("user32",CharSet=CharSet.Unicode)]
    static extern IntPtr OpenDesktop(string name,int flags,bool inherit,int access);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr h,IntPtr order,int x,int y,int w,int height,int flags);
    const int access=0x0002|0x0001|0x0080;
    static int Cover(string name){
        var desktop=OpenDesktop(name,0,false,access);
        if(desktop==IntPtr.Zero||!SetThreadDesktop(desktop))return 5;
        var zero=IntPtr.Zero;
        var app=CreateWindowEx(0,"STATIC","",0x80000000,40,40,360,240,zero,zero,zero,zero);
        var overlay=CreateWindowEx(0x08000000,"STATIC","",0x80000000,40,40,360,240,zero,zero,zero,zero);
        if(app==zero||overlay==zero)return 6;
        try {
            string command;
            while((command=Console.ReadLine())!=null){
                ShowWindow(app,0);
                ShowWindow(overlay,0);
                if(command!="clear"){
                    var target=command=="overlay"?overlay:app;
                    int width=command=="small"?90:360;
                    // SWP_NOACTIVATE | SWP_SHOWWINDOW on the test desktop only.
                    if(!SetWindowPos(target,zero,40,40,width,240,0x50))return 7;
                }
                Console.WriteLine((command=="overlay"?overlay:app).ToInt64());Console.Out.Flush();
            }
        } finally {DestroyWindow(app);DestroyWindow(overlay);}
        return 0;
    }
    static int Main(string[] args) {
        if(args.Length>0)return Cover(args[0]);
        var zero=IntPtr.Zero;
        var name="JingyuTest"+Guid.NewGuid().ToString("N");
        var desktop=CreateDesktop(name,zero,zero,0,access,zero);
        if(desktop==zero || !SetThreadDesktop(desktop))return 2;
        var h=CreateWindowEx(0,"STATIC","",0x80000000,40,40,360,240,zero,zero,zero,zero);
        if(h==zero)return 3;
        try {
            Expect(h,"normal");
            ShowWindow(h,4); // SW_SHOWNOACTIVATE
            Expect(h,"game");
            ShowWindow(h,7); // SW_SHOWMINNOACTIVE
            if(!IsIconic(h))return 4;
            Expect(h,"normal");
            ShowWindow(h,4);
            Expect(h,"game");
            var path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fixture-office.exe");
            using(var other=Process.Start(new ProcessStartInfo(path,name){
                UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true
            })){
                try{
                    for(int i=0;i<5;i++){
                        foreach(var op in new[]{"cover","clear","small","overlay","clear"}){
                            other.StandardInput.WriteLine(op);
                            var active=new IntPtr(long.Parse(other.StandardOutput.ReadLine()));
                            var selected=Activity.ResolveForeground(h,active,active,0);
                            bool switching=op=="cover"||op=="small";
                            if(selected!=(switching?active:h))return 8;
                            if(switching && Activity.SampleWindow(selected,0)=="game")return 10;
                            if(Activity.ResolveForeground(h,active,h,0)!=h)return 11;
                            if(Activity.ResolveForeground(h,h,h,0)!=h)return 12;
                            // Deliberately pass the stale game HWND, even after another app covers it.
                            if(IsIconic(h))return 9;
                            Expect(h,op=="cover"?"normal":"game");
                        }
                    }
                } finally {other.StandardInput.Close();other.WaitForExit(3000);}
            }
            ShowWindow(h,0);
            Expect(h,"normal");
            return 0;
        } finally {DestroyWindow(h);}
    }
}
