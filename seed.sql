-- Seed script. Run AFTER schema.sql:  sqlite3 data/crm.db < seed.sql
-- Contains ONLY default settings and WhatsApp templates.
-- No demo, sample, or real client data is ever included in source control.
-- The first super_admin user is created by the app on first run.

PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('company_name','My Agency'),
  ('currency','INR'),
  ('country_code','91'),
  ('backup_dir','backups'),
  ('followup_reengage_days','60');

INSERT OR IGNORE INTO templates (name, category, body) VALUES
  ('New Lead Follow-up','New Lead','Hello {{Client Name}}, thank you for showing interest in our services. I wanted to follow up and check if you would like to discuss your requirements further.'),
  ('Meeting Follow-up','Interested Client','Hello {{Client Name}}, it was great meeting you. I wanted to reconnect regarding our discussion and see how we can move forward.'),
  ('Proposal Follow-up','Interested Client','Hello {{Client Name}}, I hope you had a chance to review the proposal we shared. Please let me know if you have any questions.'),
  ('Project Completion','Existing Client','Hello {{Client Name}}, your project has been successfully completed. Thank you for trusting us. We look forward to working with you again.'),
  ('Payment Reminder','Payment','Hello {{Client Name}}, this is a gentle reminder regarding the pending payment of {{Pending Amount}} for your project. Please let me know when we can expect the payment.');
