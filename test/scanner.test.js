import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { classify, personKey } from '../scanner/classify.js';
import { buildTables, parseColumnsCsv, parseJs, parsePhp, parsePrisma, parsePython, parseRuby, parseSql } from '../scanner/schemas.js';
import { checkCode, isAadhaar } from '../scanner/checks.js';
import { vendorForPackage, vendorsInLine } from '../scanner/vendors.js';
import { forUpload, scan } from '../scanner/scan.js';

const names = (ops, table) => buildTables(ops).find((t) => t.name === table)?.columns.map((c) => c.name);
const cat = (c, t = 'customers', type = 'text') => classify(c, t, type)?.category ?? null;

test('recognises Indian personal data under different naming styles', () => {
  for (const n of ['aadhaar_number', 'aadharNo', 'AadhaarNumber', 'pan', 'panCard', 'voter_id', 'passportNumber']) assert.equal(cat(n), 'government_id', n);
  for (const n of ['email', 'userEmail', 'mobile_no', 'whatsappNumber', 'shipping_address', 'address1', 'pincode']) assert.equal(cat(n), 'contact', n);
  for (const n of ['upi_id', 'bank_account_number', 'ifsc_code', 'monthly_income']) assert.equal(cat(n), 'financial', n);
  for (const n of ['ip_address', 'last_login_ip', 'fcm_token', 'mac_address']) assert.equal(cat(n), 'device', n);
  assert.equal(cat('father_name'), 'family');
  assert.equal(cat('caste_category'), 'beliefs');
  assert.equal(cat('blood_type'), 'health');
});

test('does not flag columns that only sound personal', () => {
  for (const n of ['email_verified', 'email_count', 'is_email_enabled', 'address_type', 'page', 'company', 'panel', 'status', 'span', 'manager', 'phone_verified']) {
    assert.equal(cat(n), null, n);
  }
  assert.equal(classify('name', 'products'), null);
  assert.equal(classify('name', 'user_roles'), null);
  assert.equal(classify('name', 'users').category, 'identity');
  assert.equal(classify('city', 'warehouses'), null);
  assert.equal(classify('whatsapp', 'users', 'BOOLEAN'), null);
});

test('SQL: create, alter, rename, drop, quoting and comments', () => {
  const ops = parseSql(`
    -- create table ghost (email text);
    CREATE TABLE IF NOT EXISTS "public"."Users" (
      id serial primary key,
      \`email\` varchar(255) default 'a,b(c)', /* main, contact */
      price numeric(10,2) check (price > 0),
      constraint u unique (email)
    );
    ALTER TABLE ONLY public."Users" ADD COLUMN phone text, ADD dob date;
    ALTER TABLE "Users" RENAME COLUMN phone TO mobile;
    ALTER TABLE "Users" DROP COLUMN dob, DROP CONSTRAINT u;
    create table temp_x (a int); drop table if exists temp_x;`, 'a.sql');
  assert.deepEqual(names(ops, 'Users'), ['id', 'email', 'price', 'mobile']);
  assert.equal(buildTables(ops).length, 1);
  assert.equal(buildTables(ops)[0].columns[1].line, 5);
});

test('Prisma: relations skipped, maps respected', () => {
  const ops = parsePrisma(`model User {
  id    Int @id
  email String @unique // login
  phoneNumber String? @map("phone_number")
  orders Order[]
  @@map("users")
}
model Order {
  id Int @id
  user User @relation(fields: [userId], references: [id])
  userId Int
}`, 'schema.prisma');
  assert.deepEqual(names(ops, 'users'), ['id', 'email', 'phone_number']);
  assert.deepEqual(names(ops, 'Order'), ['id', 'userId']);
});

test('Django and SQLAlchemy', () => {
  const ops = parsePython(`
class Patient(models.Model):
    name = models.CharField(max_length=100)
    doctor = models.ForeignKey("Doctor", on_delete=models.CASCADE)

    class Meta:
        db_table = "clinic_patients"

class Member(AbstractUser):
    phone = models.CharField(max_length=15)

class PatientSerializer(serializers.Serializer):
    secret = serializers.CharField()

class Account(Base):
    __tablename__ = "accounts"
    id = Column(Integer, primary_key=True)
    email = db.Column(db.String(120))
    mobile: Mapped[str] = mapped_column(String(15))
`, 'models.py');
  assert.deepEqual(names(ops, 'clinic_patients'), ['name', 'doctor_id']);
  assert.ok(names(ops, 'Member').includes('email') && names(ops, 'Member').includes('phone'));
  assert.deepEqual(names(ops, 'accounts'), ['id', 'email', 'mobile']);
  assert.equal(names(ops, 'PatientSerializer'), undefined);
});

test('Rails and Laravel', () => {
  const rails = parseRuby(`create_table "users", force: :cascade do |t|
  t.string "email", null: false
  t.references :company
  t.index ["email"], name: "idx"
end
add_column :users, :phone, :string
remove_column :users, :company_id`, 'schema.rb');
  assert.deepEqual(names(rails, 'users'), ['email', 'phone']);
  const php = parsePhp(`Schema::create('users', function (Blueprint $table) {
    $table->id();
    $table->string('email')->unique();
    $table->index('email');
    $table->rememberToken();
  });
  Schema::table('users', function (Blueprint $table) { $table->string('phone'); });`, 'm.php');
  assert.deepEqual(names(php, 'users'), ['email', 'remember_token', 'phone']);
});

test('Mongoose, Sequelize, Drizzle and TypeORM', () => {
  const mongoose = parseJs(`const userSchema = new mongoose.Schema({
    email: { type: String, required: true },
    address: { city: String, pincode: { type: String } },
    children: [{ name: String, dob: Date }],
    age: Number,
  }, { timestamps: true });
  export default mongoose.model('User', userSchema);`, 'user.js');
  assert.deepEqual(names(mongoose, 'User'), ['email', 'address.city', 'address.pincode', 'children.name', 'children.dob', 'age']);
  const sequelize = parseJs("const U = sequelize.define('User', { email: DataTypes.STRING, phone: { type: DataTypes.STRING } });", 'u.js');
  assert.deepEqual(names(sequelize, 'User'), ['email', 'phone']);
  const drizzle = parseJs("export const users = pgTable('users', { id: serial('id').primaryKey(), fullName: text('full_name'), phone: varchar({ length: 15 }) });", 'd.ts');
  assert.deepEqual(names(drizzle, 'users'), ['id', 'full_name', 'phone']);
  const typeorm = parseJs(`@Entity('app_users')
  export class User {
    @PrimaryGeneratedColumn() id: number;
    @Column({ name: 'email_address', unique: true }) email: string;
    @Column() phone?: string;
  }`, 'u.ts');
  assert.deepEqual(names(typeorm, 'app_users'), ['id', 'email_address', 'phone']);
});

test('CSV export needs its headings', () => {
  assert.deepEqual(names(parseColumnsCsv('table_name,column_name,data_type\nusers,email,text\nusers,phone,text\n', 'c.csv'), 'users'), ['email', 'phone']);
  assert.throws(() => parseColumnsCsv('a,b\n1,2', 'c.csv'), /table_name/);
});

test('Aadhaar check digit', () => {
  assert.ok(isAadhaar('9999 4105 7058'));
  assert.ok(!isAadhaar('9999 4105 7059'));
  assert.ok(!isAadhaar('1234 5678 9012'));
});

test('code checks', () => {
  const hit = (src, o) => checkCode(src, o).map((f) => f.check);
  assert.deepEqual(hit('console.log("sent to", user.email)'), ['personal-data-in-logs']);
  assert.deepEqual(hit('logger.info(f"otp for {phone}")'), ['personal-data-in-logs']);
  assert.deepEqual(hit('console.log("email sent")'), []);
  assert.deepEqual(hit('console.log(req.body)'), ['personal-data-in-logs']);
  assert.deepEqual(hit('console.log(user.email) // nyasi-ignore'), []);
  assert.deepEqual(hit('fetch(`/x?email=${user.email}`)'), ['personal-data-in-url']);
  assert.deepEqual(hit('<label><input type="checkbox" checked> I agree</label>', { markup: true }), ['preticked-consent']);
  assert.deepEqual(hit('<Checkbox defaultChecked onChange={(e) => set(e)} /> Send me offers', { markup: true }), ['preticked-consent']);
  assert.deepEqual(hit('<input type="checkbox" checked={agreed}> I agree', { markup: true }), []);
  assert.deepEqual(hit('<input type="checkbox"> I agree', { markup: true }), []);
  const tag = '<script src="https://www.googletagmanager.com/gtag/js"></script>';
  assert.deepEqual(hit(tag, { markup: true }), ['tracker-before-consent']);
  assert.deepEqual(hit(tag.replace('<script', '<script type="text/plain" data-nyasi-purpose="analytics"'), { markup: true }), []);
});

test('evidence hides the values it found', () => {
  const [f] = checkCode("aadhaar: '9999 4105 7058'");
  assert.ok(!f.evidence.includes('9999') && !f.evidence.includes('4105'));
});

test('vendors by package and by exact host', () => {
  assert.equal(vendorForPackage('@aws-sdk/client-s3').id, 'aws');
  assert.equal(vendorForPackage('sentry_sdk').id, 'sentry');
  assert.equal(vendorForPackage('express'), null);
  assert.equal(vendorForPackage('@vercel/blob').id, 'vercel');
  assert.equal(vendorForPackage('@vercel/og'), null, 'draws pictures on your own server');
  assert.equal(vendorsInLine('fetch("https://api.razorpay.com/v1")')[0].id, 'razorpay');
  assert.deepEqual(vendorsInLine('https://notstripe.com.evil.dev/api.stripe.com'), []);
});

test('person key', () => {
  assert.equal(personKey('users', [{ name: 'id' }, { name: 'email' }]), 'id');
  assert.equal(personKey('orders', [{ name: 'id' }, { name: 'customer_id' }]), 'customer_id');
  assert.equal(personKey('subscribe_list', [{ name: 'id' }, { name: 'email' }]), 'email');
});

test('full scan of the sample shop finds every planted problem', async () => {
  const r = await scan(fileURLToPath(new URL('../examples/chai-shop', import.meta.url)));
  assert.deepEqual(r.tables.map((t) => t.name).sort(), ['addresses', 'customers', 'orders', 'web_events', 'wholesale_kyc']);
  assert.deepEqual(new Set(r.findings.map((f) => f.check)), new Set(['plain-id-column', 'id-number-in-code', 'public-files',
    'tracker-before-consent', 'preticked-consent', 'personal-data-in-logs', 'personal-data-in-url']));
  assert.deepEqual(r.vendors.map((v) => v.id).sort(), ['aws', 'google-analytics', 'meta-pixel', 'moengage', 'msg91', 'razorpay', 'sentry']);
  const sent = JSON.stringify(forUpload(r));
  assert.ok(!sent.includes('req.body') && !sent.includes('chai-kyc'), 'code is not uploaded');
});

test('flags a contact export and ignores node_modules', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpdp-'));
  writeFileSync(join(dir, 'leads.csv'), Array.from({ length: 30 }, (_, i) => `p${i}@gmail.com`).join('\n'));
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, 'node_modules', 'x.sql'), 'create table users (email text);');
  const r = await scan(dir);
  assert.deepEqual(r.findings.map((f) => f.check), ['contacts-in-repo']);
  assert.equal(r.tables.length, 0);
});
