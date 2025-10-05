const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// סטטיק
app.use(express.static(path.join(__dirname, 'public')));

// Fallback ל-index.html (אפליקציה יחידה)
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Note: Web Speech API works on HTTPS or localhost in supported browsers.');
});
