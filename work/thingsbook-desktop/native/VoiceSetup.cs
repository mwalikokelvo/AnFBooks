using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Text;
using System.Windows.Forms;

[assembly:AssemblyTitle("AnF Books Personal Voice Setup")]
[assembly:AssemblyVersion("1.0.0.0")]
internal sealed class VoiceSetup : Form {
  readonly string root = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
  readonly Button install = new Button { Text="Manual fallback: choose a model file you already have", AutoSize=true };
  readonly Button download = new Button { Text="Download model in app and prepare both voices (219 MB)", AutoSize=true };
  readonly Button pause = new Button { Text="Pause", AutoSize=true, Visible=false };
  readonly Button resume = new Button { Text="Resume", AutoSize=true, Visible=false };
  readonly Button cancel = new Button { Text="Cancel download", AutoSize=true, Visible=false };
  readonly TextBox token = new TextBox { Width=520, UseSystemPasswordChar=true };
  volatile bool pauseWanted, cancelWanted;
  Thread downloadThread;
  readonly TextBox log = new TextBox { Multiline=true, ReadOnly=true, ScrollBars=ScrollBars.Vertical, Dock=DockStyle.Fill, Font=new Font("Consolas",10) };
  readonly ProgressBar progress = new ProgressBar { Dock=DockStyle.Bottom, Height=18 };
  Process worker;
  // Pinned official model (revision, size, SHA-256 measured 2026-12-28).
  // It is gated: the licence terms below are shown here in the app, and the
  // download runs here too — the user is never sent to a browser. A token
  // from an approved account is used for this request only, never stored.
  const string ModelUrl="https://huggingface.co/kyutai/pocket-tts/resolve/983151f13aaeab1b13c1e5e3c2c383d49a9edf3f/languages/english/model.safetensors";
  const long ModelSize=219029196;
  const string ModelSha256="fb0dc01b0d4d2e1c905b7a3e0676e3d9c96d5ae460e24e3ab94981805babf997";

  [STAThread] static void Main() {
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    Application.Run(new VoiceSetup());
  }
  VoiceSetup() {
    Text="AnF Books - Your two personal reading voices"; Width=760; Height=560; MinimumSize=new Size(640,460);
    StartPosition=FormStartPosition.CenterScreen; BackColor=Color.FromArgb(247,245,239); Font=new Font("Segoe UI",10);
    var heading=new Label { Text="Always & Forever  /  Amazing Voice", Font=new Font("Segoe UI",18,FontStyle.Bold), AutoSize=true };
    var description=new Label { Text="One-time private setup, entirely in this window — no browser, no download page.\nLicence: Kyutai Pocket TTS model, CC-BY-4.0, gated. Prohibited use includes voice\nimpersonation or cloning without explicit lawful consent, misinformation, and\nunlawful or harmful content; use must comply with applicable law. Only continue\nif your account has accepted those terms. Paste that account's access token below\n(used for this download only, never stored), then download: 219 MB, mind data caps.\nYour recordings and books stay on this computer.", AutoSize=true, Padding=new Padding(0,8,0,8) };
    var tokenLabel=new Label { Text="Hugging Face access token (approved account; memory only):", AutoSize=true };
    download.Click+=(s,e)=>DownloadModel();
    pause.Click+=(s,e)=>{ pauseWanted=true; };
    resume.Click+=(s,e)=>DownloadModel();
    cancel.Click+=(s,e)=>{ cancelWanted=true; };
    install.Click+=(s,e)=>ChooseModel();
    var panel=new FlowLayoutPanel { Dock=DockStyle.Top, Height=330, Padding=new Padding(18), FlowDirection=FlowDirection.TopDown, WrapContents=false };
    panel.Controls.Add(heading);panel.Controls.Add(description);panel.Controls.Add(tokenLabel);panel.Controls.Add(token);
    panel.Controls.Add(download);panel.Controls.Add(pause);panel.Controls.Add(resume);panel.Controls.Add(cancel);panel.Controls.Add(install);
    Controls.Add(log);Controls.Add(panel);Controls.Add(progress);
    log.Text="Your existing library is not changed.\r\nClose narration in AnF Books before installation.\r\nThe setup verifies the exact official model, generates both reading previews,\r\nand installs a voice pack for AnF Books Windows 1.9.0.\r\nA previous voice pack is retained if installation fails.\r\nAndroid needs a separate compatible on-device voice engine.\r\n";
    FormClosing+=(s,e)=>{ if(worker!=null&&!worker.HasExited) { e.Cancel=true; MessageBox.Show("Voice preparation is still running. Keep this window open until it completes.","Preparing voices"); } };
  }
  void Append(string value) { if(value==null||IsDisposed)return; if(InvokeRequired){BeginInvoke(new Action<string>(Append),value);return;}log.AppendText(value+Environment.NewLine); }
  void SetDownloadUi(bool running,bool paused) {
    if(InvokeRequired){BeginInvoke(new Action<bool,bool>(SetDownloadUi),running,paused);return;}
    download.Enabled=!running; install.Enabled=!running;
    pause.Visible=running&&!paused; resume.Visible=paused; cancel.Visible=running||paused;
    progress.Style=ProgressBarStyle.Blocks;
  }
  void DownloadModel() {
    if(downloadThread!=null&&downloadThread.IsAlive)return;
    if(worker!=null&&!worker.HasExited)return;
    pauseWanted=false; cancelWanted=false;
    string bearer=token.Text.Trim();
    string part=Path.Combine(root,"model.safetensors.part"), dest=Path.Combine(root,"model.safetensors");
    SetDownloadUi(true,false);
    downloadThread=new Thread(()=>{
      try{
        long offset=File.Exists(part)?new FileInfo(part).Length:0;
        if(offset>ModelSize){File.Delete(part);offset=0;}
        if(offset<ModelSize){
          ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
          var request=(HttpWebRequest)WebRequest.Create(ModelUrl);
          request.UserAgent="AnF-Books"; request.AllowAutoRedirect=true;
          if(bearer.Length>0)request.Headers[HttpRequestHeader.Authorization]="Bearer "+bearer;
          if(offset>0)request.AddRange(offset);
          using(var response=(HttpWebResponse)request.GetResponse()){
            bool append=offset>0&&response.StatusCode==HttpStatusCode.PartialContent;
            if(!append)offset=0;
            using(var input=response.GetResponseStream())
            using(var output=new FileStream(part,append?FileMode.Append:FileMode.Create,FileAccess.Write,FileShare.None)){
              var buffer=new byte[65536]; int count; long received=offset; int lastPercent=-1;
              while((count=input.Read(buffer,0,buffer.Length))>0){
                if(cancelWanted)throw new OperationCanceledException("cancelled");
                if(pauseWanted)throw new OperationCanceledException("paused");
                if(received+count>ModelSize)throw new InvalidDataException("Download was larger than its pinned size; discarded.");
                output.Write(buffer,0,count); received+=count;
                int percent=(int)(received*100/ModelSize);
                if(percent!=lastPercent){lastPercent=percent;BeginInvoke(new Action(()=>{progress.Value=percent;Append("Downloading in app… "+(received/1048576)+" MB of 219 MB ("+percent+"%).");}));}
              }
              output.Flush(true);
            }
          }
        }
        if(new FileInfo(part).Length!=ModelSize)throw new InvalidDataException("Download stopped early. Resume to continue from where it stopped.");
        Append("Verifying SHA-256 before anything installs…");
        string digest;
        using(var sha=SHA256.Create())using(var stream=File.OpenRead(part))
          digest=BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
        if(digest!=ModelSha256){File.Delete(part);throw new InvalidDataException("Downloaded model did not match its pinned SHA-256, so it was discarded and nothing was installed. Retry the download.");}
        if(File.Exists(dest))File.Delete(dest);
        File.Move(part,dest);
        Append("Model downloaded and verified in the app. Preparing both voices…");
        SetDownloadUi(false,false);
        BeginInvoke(new Action(()=>PrepareModel(dest)));
      }catch(OperationCanceledException e){
        if(e.Message=="cancelled"){try{File.Delete(part);}catch{} Append("Download cancelled. Nothing was installed."); SetDownloadUi(false,false);}
        else{Append("Paused. Resume continues from where it stopped."); SetDownloadUi(false,true);}
      }catch(WebException e){
        var httpResponse=e.Response as HttpWebResponse;
        HttpStatusCode? status=httpResponse==null?(HttpStatusCode?)null:httpResponse.StatusCode;
        Append(status==HttpStatusCode.Unauthorized||status==HttpStatusCode.Forbidden
          ? "The model source refused this download: the account behind the token has not accepted the gated licence terms above, or the token is wrong. Nothing was installed. Accept the terms on your account, then retry here — or use the manual fallback below with a file you already have."
          : "Download failed ("+(status==null?e.Message:status.ToString())+"). Nothing was installed; retry resumes from where it stopped.");
        SetDownloadUi(false,File.Exists(part));
      }catch(Exception e){
        Append("Download failed: "+e.Message+" Nothing was installed; retry resumes from where it stopped.");
        SetDownloadUi(false,File.Exists(part));
      }
    }){IsBackground=true};
    downloadThread.Start();
  }
  void ChooseModel() {
    if(worker!=null&&!worker.HasExited)return;
    using(var picker=new OpenFileDialog { Title="Choose the official Kyutai model.safetensors", Filter="Safetensors model|*.safetensors", InitialDirectory=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Downloads") }) {
      if(picker.ShowDialog(this)!=DialogResult.OK)return;
      PrepareModel(picker.FileName);
    }
  }
  void PrepareModel(string modelPath) {
    if(worker!=null&&!worker.HasExited)return;
    {
      string python=Path.Combine(root,"runtime","python.exe"),script=Path.Combine(root,"voice-setup.py");
      if(!File.Exists(python)||!File.Exists(script)){MessageBox.Show("Keep this setup EXE inside the ThingsBook-Speech folder with its runtime and voice-setup.py.");return;}
      var info=new ProcessStartInfo(python) { Arguments="-u \""+script+"\" --install --weights \""+modelPath+"\"", WorkingDirectory=root, UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8 };
      info.EnvironmentVariables["PYTHONIOENCODING"]="utf-8";
      worker=new Process { StartInfo=info,EnableRaisingEvents=true };
      worker.OutputDataReceived+=(s,e)=>Append(e.Data);worker.ErrorDataReceived+=(s,e)=>Append(e.Data);
      worker.Exited+=(s,e)=>{ int code=worker.ExitCode;BeginInvoke(new Action(()=>{ install.Enabled=true;progress.Style=ProgressBarStyle.Blocks;progress.Value=code==0?100:0;Append(code==0?"READY: Open a book in AnF Books and select Always & Forever or Amazing Voice in Voice. Listen to the generated previews to judge the match.":"NOT INSTALLED: Read the message above. Your existing library and previous voice pack are unchanged."); })); };
      install.Enabled=false;progress.Style=ProgressBarStyle.Marquee;
      Append("Verifying model and preparing both voices. This can take several minutes...");
      try{worker.Start();worker.BeginOutputReadLine();worker.BeginErrorReadLine();}
      catch{worker=null;install.Enabled=true;progress.Style=ProgressBarStyle.Blocks;Append("Could not start the bundled voice runtime.");}
    }
  }
}
