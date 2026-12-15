import express from 'express';
import { db } from './db.js';

export const router = express.Router();

router.post('/signup', async (req, res) => {
  console.log('new signup', req.body.email, req.body.mobile);
  const customer = await db.customers.create(req.body);
  await fetch(`https://api.msg91.com/api/v5/otp?mobile=${customer.mobile}`, { method: 'POST' });
  res.redirect('/welcome');
});
