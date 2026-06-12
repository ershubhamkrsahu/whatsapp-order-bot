const http = require('http');
const { spawn } = require('child_process');

function checkNgrok() {
  return new Promise((resolve) => {
    const options = {
      hostname: '127.0.0.1',
      port: 4040,
      path: '/api/tunnels',
      method: 'GET'
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const tunnels = JSON.parse(data).tunnels;
          const httpsTunnel = tunnels.find(t => t.public_url.startsWith('https'));
          resolve(httpsTunnel ? httpsTunnel.public_url : null);
        } catch(e) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.end();
  });
}

async function start() {
  let url = await checkNgrok();
  
  if (url) {
    console.log('\n==================================');
    console.log('Using existing ngrok tunnel:');
    console.log(`Server URL:  http://localhost:3000`);
    console.log(`Webhook URL: ${url}/webhook`);
    console.log(`Ngrok URL:   ${url}`);
    console.log('==================================\n');
    process.stdin.resume(); // keep alive so concurrently doesn't terminate
    return;
  }
  
  // start ngrok silently
  console.log('Starting new ngrok tunnel...');
  const ngrokProcess = spawn('ngrok', ['http', '3000'], { stdio: 'pipe', shell: true });
  
  // Resume stdout to prevent buffer from filling up and blocking ngrok
  if (ngrokProcess.stdout) {
    ngrokProcess.stdout.resume();
  }
  
  // Read output in case of error
  ngrokProcess.stderr.on('data', (data) => {
    console.error(`Ngrok Error: ${data}`);
  });
  
  let printed = false;
  const poll = async () => {
    const newUrl = await checkNgrok();
    if (newUrl) {
      if (!printed) {
        console.log('\n==================================');
        console.log(`Server URL:  http://localhost:3000`);
        console.log(`Webhook URL: ${newUrl}/webhook`);
        console.log(`Ngrok URL:   ${newUrl}`);
        console.log('==================================\n');
        printed = true;
      }
    } else {
      setTimeout(poll, 1000);
    }
  };
  setTimeout(poll, 1000);
  
  ngrokProcess.on('close', (code) => {
    if (code !== 0) {
      console.log(`ngrok process exited with code ${code}`);
    }
    process.exit(code);
  });
}

start();
