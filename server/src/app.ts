import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import jobs from './data/jobs.json' with { type: 'json' };
import { STATUSES, type Status, type Store } from './store.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function createApp(store: Store, origin = 'http://localhost:3000') {
  const app = express();
  app.use(cors({ origin }));
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/jobs', (req, res) => {
    const [search, location, jobType] = ['search', 'location', 'jobType'].map((k) => text(req.query[k], 100).toLowerCase());
    res.json(
      jobs.filter(
        (job) =>
          (!search || `${job.title} ${job.company}`.toLowerCase().includes(search)) &&
          (!location || job.location.toLowerCase().includes(location)) &&
          (!jobType || job.jobType.toLowerCase() === jobType),
      ),
    );
  });

  app.get('/api/jobs/:id', (req, res) => {
    const job = jobs.find((j) => j.id === req.params.id);
    if (job) res.json(job);
    else res.status(404).json({ message: 'No such job' });
  });

  // Everything below belongs to one visitor. The browser makes up a long random key and
  // sends it with each request. It stands in for a login and must be kept secret.
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const key = req.get('x-visitor-key') ?? '';
    if (!/^[\w-]{32,64}$/.test(key)) {
      res.status(401).json({ message: 'Missing or invalid visitor key' });
      return;
    }
    res.locals.owner = key;
    next();
  });

  app.get('/api/applications', (_req, res) => {
    res.json(store.applications(res.locals.owner));
  });

  app.post('/api/applications', (req, res) => {
    const body = req.body ?? {};
    const application = {
      jobId: text(body.jobId, 50),
      name: text(body.name, 100),
      email: text(body.email, 200),
      resume: text(body.resume, 200) || 'No file',
      coverLetter: text(body.coverLetter, 5000),
    };
    const problems = [
      !jobs.some((j) => j.id === application.jobId) && 'This job does not exist',
      !application.name && 'Enter your name',
      !EMAIL.test(application.email) && 'Enter a valid email address',
    ].filter(Boolean);
    if (problems.length) {
      res.status(400).json({ message: problems.join('. ') });
      return;
    }
    const id = store.apply(res.locals.owner, application);
    if (id) res.status(201).json({ id, message: 'Application submitted.' });
    else res.status(409).json({ message: 'You have already applied for this job.' });
  });

  app.patch('/api/applications/:id', (req, res) => {
    const status = req.body?.status as Status;
    if (!STATUSES.includes(status)) res.status(400).json({ message: `Status must be one of: ${STATUSES.join(', ')}` });
    else if (store.setStatus(res.locals.owner, req.params.id, status)) res.json({ message: 'Status updated.' });
    else res.status(404).json({ message: 'No such application' });
  });

  app.delete('/api/applications/:id', (req, res) => {
    if (store.withdraw(res.locals.owner, req.params.id)) res.status(204).end();
    else res.status(404).json({ message: 'No such application' });
  });

  app.get('/api/savedJobs', (_req, res) => {
    res.json(store.saved(res.locals.owner));
  });

  app.post('/api/savedJobs', (req, res) => {
    const jobId = text(req.body?.jobId, 50);
    if (!jobs.some((j) => j.id === jobId)) {
      res.status(400).json({ message: 'This job does not exist' });
      return;
    }
    store.save(res.locals.owner, jobId);
    res.status(201).json({ message: 'Job saved.' });
  });

  app.delete('/api/savedJobs/:jobId', (req, res) => {
    store.unsave(res.locals.owner, req.params.jobId);
    res.status(204).end();
  });

  app.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ message: status < 500 ? 'The request could not be read' : 'Something went wrong on the server' });
  });
  return app;
}
