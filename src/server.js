require('dotenv').config();

const express = require('express');
const campaignRoutes = require('./routes/campaignRoutes');
const { startDeadlineCron } = require('./jobs/deadlineJob');

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api', campaignRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error', details: err.message });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
  startDeadlineCron();
});
