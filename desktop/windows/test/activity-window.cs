// Run on a private, non-interactive desktop. Never activate it or touch user windows.
using System;
using System.Runtime.InteropServices;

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
        if(actual!=expected)throw new Exception("expected "+expected+", received "+actual);
        Console.WriteLine(actual);
    }
    static int Main() {
        var zero=IntPtr.Zero;
        var desktop=CreateDesktop("JingyuTest"+Guid.NewGuid().ToString("N"),zero,zero,0,0x0002|0x0001|0x0080,zero);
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
            ShowWindow(h,0);
            Expect(h,"normal");
            return 0;
        } finally {DestroyWindow(h);}
    }
}
