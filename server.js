// server.js - Complete Backend for SmartPark Payroll Management System
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2');

const app = express();
const PORT = 5000;
const JWT_SECRET = 'smartpark_super_secret_key_2026_change_in_production';

// Middleware
app.use(cors());
app.use(express.json());

// MySQL Database Connection
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'pssms'
});

// Connect to MySQL
db.connect((err) => {
    if (err) {
        console.error('Database connection failed:', err);
        process.exit(1);
    }
    console.log('✅ Connected to MySQL database');
    
    // Create tables if they don't exist
    createTables();
});

// Create all necessary tables
function createTables() {
    // Users table
    const createUsersTable = `
        CREATE TABLE IF NOT EXISTS users (
            id INT PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(50) DEFAULT 'Staff',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `;
    
    // Employees table
    const createEmployeesTable = `
        CREATE TABLE IF NOT EXISTS employees (
            id INT PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(100) NOT NULL,
            dept VARCHAR(100) NOT NULL,
            role VARCHAR(100) NOT NULL,
            salary DECIMAL(12, 0) NOT NULL,
            status ENUM('Active', 'On Leave', 'Terminated') DEFAULT 'Active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
    `;
    
    // Departments table
    const createDepartmentsTable = `
        CREATE TABLE IF NOT EXISTS departments (
            id INT PRIMARY KEY AUTO_INCREMENT,
            name VARCHAR(100) UNIQUE NOT NULL,
            head VARCHAR(100) NOT NULL,
            employees INT DEFAULT 0,
            budget DECIMAL(12, 0) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
    `;
    
    // Salary history table
    const createSalaryHistoryTable = `
        CREATE TABLE IF NOT EXISTS salary_history (
            id INT PRIMARY KEY AUTO_INCREMENT,
            employee_id INT NOT NULL,
            employee_name VARCHAR(100) NOT NULL,
            department VARCHAR(100) NOT NULL,
            gross_salary DECIMAL(12, 0) NOT NULL,
            nssf DECIMAL(12, 0) NOT NULL,
            paye DECIMAL(12, 0) NOT NULL,
            net_salary DECIMAL(12, 0) NOT NULL,
            month INT,
            year INT,
            processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
        )
    `;
    
    // Sessions table for logout
    const createSessionsTable = `
        CREATE TABLE IF NOT EXISTS sessions (
            id INT PRIMARY KEY AUTO_INCREMENT,
            token VARCHAR(500) NOT NULL,
            user_id INT NOT NULL,
            expires_at TIMESTAMP NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `;
    
    db.query(createUsersTable, (err) => {
        if (err) console.error('Error creating users table:', err);
        else console.log('✅ Users table ready');
    });
    
    db.query(createEmployeesTable, (err) => {
        if (err) console.error('Error creating employees table:', err);
        else console.log('✅ Employees table ready');
    });
    
    db.query(createDepartmentsTable, (err) => {
        if (err) console.error('Error creating departments table:', err);
        else console.log('✅ Departments table ready');
    });
    
    db.query(createSalaryHistoryTable, (err) => {
        if (err) console.error('Error creating salary_history table:', err);
        else console.log('✅ Salary history table ready');
    });
    
    db.query(createSessionsTable, (err) => {
        if (err) console.error('Error creating sessions table:', err);
        else console.log('✅ Sessions table ready');
    });
    
    // Insert default admin user if not exists
    insertDefaultAdmin();
    
    // Insert sample data if tables are empty
    insertSampleData();
}

// Insert default admin user
async function insertDefaultAdmin() {
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const checkAdmin = 'SELECT id FROM users WHERE email = ?';
    db.query(checkAdmin, ['admin@smartpark.com'], (err, results) => {
        if (err) return;
        if (results.length === 0) {
            const insertAdmin = 'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)';
            db.query(insertAdmin, ['Administrator', 'admin@smartpark.com', hashedPassword, 'Administrator'], (err) => {
                if (err) console.error('Error inserting admin:', err);
                else console.log('✅ Default admin created: admin@smartpark.com / admin123');
            });
        }
    });
}

// Insert sample data if tables are empty
function insertSampleData() {
    // Check if employees table is empty
    db.query('SELECT COUNT(*) as count FROM employees', (err, results) => {
        if (err) return;
        if (results[0].count === 0) {
            const sampleEmployees = [
                ['Jean Pierre', 'Engineering', 'Senior Dev', 450000, 'Active'],
                ['Marie Claire', 'HR', 'HR Specialist', 380000, 'Active'],
                ['David Habimana', 'Finance', 'Accountant', 420000, 'On Leave'],
                ['Alice Mukamana', 'Marketing', 'Content Lead', 350000, 'Active']
            ];
            
            sampleEmployees.forEach(emp => {
                db.query('INSERT INTO employees (name, dept, role, salary, status) VALUES (?, ?, ?, ?, ?)', emp, (err) => {
                    if (err) console.error('Error inserting sample employee:', err);
                });
            });
            console.log('✅ Sample employees inserted');
        }
    });
    
    // Check if departments table is empty
    db.query('SELECT COUNT(*) as count FROM departments', (err, results) => {
        if (err) return;
        if (results[0].count === 0) {
            const sampleDepts = [
                ['Engineering', 'Jean Pierre', 12, 5400000],
                ['HR', 'Marie Claire', 5, 1900000],
                ['Finance', 'David Habimana', 4, 1680000],
                ['Marketing', 'Alice Mukamana', 6, 2100000]
            ];
            
            sampleDepts.forEach(dept => {
                db.query('INSERT INTO departments (name, head, employees, budget) VALUES (?, ?, ?, ?)', dept, (err) => {
                    if (err) console.error('Error inserting sample department:', err);
                });
            });
            console.log('✅ Sample departments inserted');
        }
    });
}

// ==================== HELPER FUNCTIONS ====================

// Calculate salary (Rwanda payroll system)
function calculateSalary(grossSalary) {
    const nssf = grossSalary * 0.03;
    const taxable = grossSalary - nssf;
    const paye = taxable * 0.15;
    const net = grossSalary - nssf - paye;
    
    return {
        gross: Math.round(grossSalary),
        nssf: Math.round(nssf),
        paye: Math.round(paye),
        net: Math.round(net),
        taxable: Math.round(taxable)
    };
}

// Authentication middleware
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Access denied. No token provided.' });
    }
    
    // Check if token is blacklisted (logged out)
    db.query('SELECT id FROM sessions WHERE token = ?', [token], (err, results) => {
        if (err) return res.status(500).json({ error: 'Server error' });
        if (results.length > 0) {
            return res.status(401).json({ error: 'Token has been invalidated. Please login again.' });
        }
        
        jwt.verify(token, JWT_SECRET, (err, user) => {
            if (err) {
                return res.status(403).json({ error: 'Invalid or expired token.' });
            }
            req.user = user;
            next();
        });
    });
}

// ==================== AUTHENTICATION ENDPOINTS ====================

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    
    // Check if user is admin or regular user
    db.query('SELECT id, name, email, password, role FROM users WHERE email = ?', [email], async (err, users) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        // Check in employees table for staff login (demo purpose)
        if (users.length === 0) {
            // For demo: allow any email with password length >= 3 as staff
            if (password.length >= 3) {
                const name = email.split('@')[0].split('.').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                const role = email.includes('admin') ? 'Administrator' : 'Staff';
                
                const token = jwt.sign({ id: Date.now(), name, email, role }, JWT_SECRET, { expiresIn: '8h' });
                
                // Don't store demo user tokens in session blacklist
                return res.json({
                    token,
                    user: { name, email, role }
                });
            }
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const user = users[0];
        const validPassword = await bcrypt.compare(password, user.password);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const token = jwt.sign(
            { id: user.id, name: user.name, email: user.email, role: user.role },
            JWT_SECRET,
            { expiresIn: '8h' }
        );
        
        res.json({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    });
});

// Register endpoint
app.post('/api/auth/register', async (req, res) => {
    const { name, email, password, role } = req.body;
    
    if (!name || !email || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }
    
    // Check if user exists
    db.query('SELECT id FROM users WHERE email = ?', [email], async (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length > 0) {
            return res.status(400).json({ error: 'User already exists with this email' });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const userRole = role || 'Staff';
        
        db.query('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
            [name, email, hashedPassword, userRole],
            (err, result) => {
                if (err) return res.status(500).json({ error: 'Error creating user' });
                
                const token = jwt.sign(
                    { id: result.insertId, name, email, role: userRole },
                    JWT_SECRET,
                    { expiresIn: '8h' }
                );
                
                res.status(201).json({
                    message: 'User created successfully',
                    token,
                    user: { id: result.insertId, name, email, role: userRole }
                });
            }
        );
    });
});

// Logout endpoint (blacklist token)
app.post('/api/auth/logout', authenticateToken, (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    // Set expiry for blacklisted token (8 hours from now)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 8);
    
    db.query('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
        [token, req.user.id, expiresAt],
        (err) => {
            if (err) return res.status(500).json({ error: 'Error during logout' });
            res.json({ message: 'Logged out successfully' });
        }
    );
});

// Get current user
app.get('/api/auth/me', authenticateToken, (req, res) => {
    res.json({ user: req.user });
});

// ==================== EMPLOYEE ENDPOINTS ====================

// Get all employees
app.get('/api/employees', authenticateToken, (req, res) => {
    db.query('SELECT * FROM employees ORDER BY id', (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

// Get single employee
app.get('/api/employees/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    db.query('SELECT * FROM employees WHERE id = ?', [id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length === 0) return res.status(404).json({ error: 'Employee not found' });
        res.json(results[0]);
    });
});

// Create employee
app.post('/api/employees', authenticateToken, (req, res) => {
    const { name, dept, role, salary, status } = req.body;
    
    if (!name || !dept || !role || !salary) {
        return res.status(400).json({ error: 'Name, department, role, and salary are required' });
    }
    
    const employeeStatus = status || 'Active';
    
    db.query('INSERT INTO employees (name, dept, role, salary, status) VALUES (?, ?, ?, ?, ?)',
        [name, dept, role, salary, employeeStatus],
        (err, result) => {
            if (err) return res.status(500).json({ error: 'Error creating employee' });
            
            // Update department employee count
            db.query('UPDATE departments SET employees = employees + 1 WHERE name = ?', [dept], (updateErr) => {
                if (updateErr) console.error('Error updating department count:', updateErr);
            });
            
            res.status(201).json({
                message: 'Employee created successfully',
                employee: { id: result.insertId, name, dept, role, salary, status: employeeStatus }
            });
        }
    );
});

// Update employee
app.put('/api/employees/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    const { name, dept, role, salary, status } = req.body;
    
    // Get old department first
    db.query('SELECT dept FROM employees WHERE id = ?', [id], (err, oldResults) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (oldResults.length === 0) return res.status(404).json({ error: 'Employee not found' });
        
        const oldDept = oldResults[0].dept;
        
        db.query('UPDATE employees SET name = ?, dept = ?, role = ?, salary = ?, status = ? WHERE id = ?',
            [name, dept, role, salary, status, id],
            (updateErr) => {
                if (updateErr) return res.status(500).json({ error: 'Error updating employee' });
                
                // Update department counts if department changed
                if (oldDept !== dept) {
                    db.query('UPDATE departments SET employees = employees - 1 WHERE name = ?', [oldDept]);
                    db.query('UPDATE departments SET employees = employees + 1 WHERE name = ?', [dept]);
                }
                
                res.json({ message: 'Employee updated successfully' });
            }
        );
    });
});

// Delete employee
app.delete('/api/employees/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    // Get department before deletion
    db.query('SELECT dept FROM employees WHERE id = ?', [id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length === 0) return res.status(404).json({ error: 'Employee not found' });
        
        const dept = results[0].dept;
        
        db.query('DELETE FROM employees WHERE id = ?', [id], (deleteErr) => {
            if (deleteErr) return res.status(500).json({ error: 'Error deleting employee' });
            
            // Update department employee count
            db.query('UPDATE departments SET employees = employees - 1 WHERE name = ?', [dept]);
            
            res.json({ message: 'Employee deleted successfully' });
        });
    });
});

// ==================== DEPARTMENT ENDPOINTS ====================

// Get all departments
app.get('/api/departments', authenticateToken, (req, res) => {
    db.query('SELECT * FROM departments ORDER BY id', (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

// Get single department
app.get('/api/departments/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    db.query('SELECT * FROM departments WHERE id = ?', [id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length === 0) return res.status(404).json({ error: 'Department not found' });
        res.json(results[0]);
    });
});

// Create department
app.post('/api/departments', authenticateToken, (req, res) => {
    const { name, head, budget, employees } = req.body;
    
    if (!name || !head || !budget) {
        return res.status(400).json({ error: 'Name, head, and budget are required' });
    }
    
    const employeeCount = employees || 0;
    
    db.query('INSERT INTO departments (name, head, employees, budget) VALUES (?, ?, ?, ?)',
        [name, head, employeeCount, budget],
        (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    return res.status(400).json({ error: 'Department name already exists' });
                }
                return res.status(500).json({ error: 'Error creating department' });
            }
            
            res.status(201).json({
                message: 'Department created successfully',
                department: { id: result.insertId, name, head, employees: employeeCount, budget }
            });
        }
    );
});

// Update department
app.put('/api/departments/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    const { name, head, budget } = req.body;
    
    db.query('UPDATE departments SET name = ?, head = ?, budget = ? WHERE id = ?',
        [name, head, budget, id],
        (err) => {
            if (err) return res.status(500).json({ error: 'Error updating department' });
            res.json({ message: 'Department updated successfully' });
        }
    );
});

// Delete department
app.delete('/api/departments/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.query('DELETE FROM departments WHERE id = ?', [id], (err) => {
        if (err) return res.status(500).json({ error: 'Error deleting department' });
        res.json({ message: 'Department deleted successfully' });
    });
});

// ==================== SALARY ENDPOINTS ====================

// Get all salary calculations for active employees
app.get('/api/salary/all', authenticateToken, (req, res) => {
    db.query('SELECT * FROM employees WHERE status = "Active"', (err, employees) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        const salaryData = employees.map(emp => {
            const calc = calculateSalary(emp.salary);
            return {
                id: emp.id,
                name: emp.name,
                dept: emp.dept,
                role: emp.role,
                status: emp.status,
                gross: calc.gross,
                nssf: calc.nssf,
                paye: calc.paye,
                net: calc.net
            };
        });
        
        // Calculate totals
        const totals = salaryData.reduce((acc, curr) => ({
            totalGross: acc.totalGross + curr.gross,
            totalNSSF: acc.totalNSSF + curr.nssf,
            totalPAYE: acc.totalPAYE + curr.paye,
            totalNet: acc.totalNet + curr.net,
            count: acc.count + 1
        }), { totalGross: 0, totalNSSF: 0, totalPAYE: 0, totalNet: 0, count: 0 });
        
        res.json({
            employees: salaryData,
            summary: {
                count: totals.count,
                totalGross: Math.round(totals.totalGross),
                totalNSSF: Math.round(totals.totalNSSF),
                totalPAYE: Math.round(totals.totalPAYE),
                totalNet: Math.round(totals.totalNet)
            }
        });
    });
});

// Get salary calculation for specific employee
app.get('/api/salary/employee/:id', authenticateToken, (req, res) => {
    const { id } = req.params;
    
    db.query('SELECT * FROM employees WHERE id = ?', [id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length === 0) return res.status(404).json({ error: 'Employee not found' });
        
        const emp = results[0];
        const calc = calculateSalary(emp.salary);
        
        res.json({
            id: emp.id,
            name: emp.name,
            dept: emp.dept,
            role: emp.role,
            status: emp.status,
            gross: calc.gross,
            nssf: calc.nssf,
            paye: calc.paye,
            net: calc.net,
            taxable: calc.taxable
        });
    });
});

// Process payroll and save to history
app.post('/api/salary/process', authenticateToken, (req, res) => {
    const { month, year } = req.body;
    const currentMonth = month || new Date().getMonth() + 1;
    const currentYear = year || new Date().getFullYear();
    
    db.query('SELECT * FROM employees WHERE status = "Active"', (err, employees) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        const salaryRecords = employees.map(emp => {
            const calc = calculateSalary(emp.salary);
            return [
                emp.id,
                emp.name,
                emp.dept,
                calc.gross,
                calc.nssf,
                calc.paye,
                calc.net,
                currentMonth,
                currentYear
            ];
        });
        
        if (salaryRecords.length === 0) {
            return res.json({ message: 'No active employees to process', records: [] });
        }
        
        const query = 'INSERT INTO salary_history (employee_id, employee_name, department, gross_salary, nssf, paye, net_salary, month, year) VALUES ?';
        
        db.query(query, [salaryRecords], (insertErr) => {
            if (insertErr) return res.status(500).json({ error: 'Error processing payroll' });
            
            // Calculate summary
            const summary = salaryRecords.reduce((acc, record) => ({
                totalGross: acc.totalGross + record[3],
                totalNSSF: acc.totalNSSF + record[4],
                totalPAYE: acc.totalPAYE + record[5],
                totalNet: acc.totalNet + record[6],
                count: acc.count + 1
            }), { totalGross: 0, totalNSSF: 0, totalPAYE: 0, totalNet: 0, count: 0 });
            
            res.json({
                message: `Payroll processed for ${currentMonth}/${currentYear}`,
                summary: {
                    count: summary.count,
                    totalGross: Math.round(summary.totalGross),
                    totalNSSF: Math.round(summary.totalNSSF),
                    totalPAYE: Math.round(summary.totalPAYE),
                    totalNet: Math.round(summary.totalNet)
                },
                processedCount: salaryRecords.length
            });
        });
    });
});

// Get salary history
app.get('/api/salary/history', authenticateToken, (req, res) => {
    const { month, year } = req.query;
    let query = 'SELECT * FROM salary_history ORDER BY processed_at DESC';
    let params = [];
    
    if (month && year) {
        query = 'SELECT * FROM salary_history WHERE month = ? AND year = ? ORDER BY processed_at DESC';
        params = [month, year];
    }
    
    db.query(query, params, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

// ==================== REPORT ENDPOINTS ====================

// Get payroll summary report
app.get('/api/reports/payroll-summary', authenticateToken, (req, res) => {
    const { department, status } = req.query;
    
    let query = 'SELECT * FROM employees WHERE 1=1';
    let params = [];
    
    if (department && department !== 'All') {
        query += ' AND dept = ?';
        params.push(department);
    }
    
    if (status && status !== 'All') {
        query += ' AND status = ?';
        params.push(status);
    }
    
    db.query(query, params, (err, employees) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        const activeEmployees = employees.filter(e => e.status === 'Active');
        
        const salaryData = activeEmployees.map(emp => {
            const calc = calculateSalary(emp.salary);
            return {
                id: emp.id,
                name: emp.name,
                dept: emp.dept,
                role: emp.role,
                gross: calc.gross,
                nssf: calc.nssf,
                paye: calc.paye,
                net: calc.net
            };
        });
        
        const summary = salaryData.reduce((acc, curr) => ({
            count: acc.count + 1,
            totalGross: acc.totalGross + curr.gross,
            totalNSSF: acc.totalNSSF + curr.nssf,
            totalPAYE: acc.totalPAYE + curr.paye,
            totalNet: acc.totalNet + curr.net
        }), { count: 0, totalGross: 0, totalNSSF: 0, totalPAYE: 0, totalNet: 0 });
        
        res.json({
            employees: salaryData,
            summary: {
                count: summary.count,
                totalGross: Math.round(summary.totalGross),
                totalNSSF: Math.round(summary.totalNSSF),
                totalPAYE: Math.round(summary.totalPAYE),
                totalNet: Math.round(summary.totalNet)
            },
            filters: { department: department || 'All', status: status || 'All' }
        });
    });
});

// Get department summary
app.get('/api/reports/department-summary', authenticateToken, (req, res) => {
    db.query('SELECT * FROM departments', (err, departments) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        // Get employee count per department from actual employees table
        db.query('SELECT dept, COUNT(*) as count, SUM(salary) as totalSalary FROM employees WHERE status = "Active" GROUP BY dept', (empErr, empResults) => {
            if (empErr) return res.status(500).json({ error: 'Database error' });
            
            const deptMap = {};
            empResults.forEach(r => {
                deptMap[r.dept] = { count: r.count, totalSalary: r.totalSalary };
            });
            
            const enhancedDepartments = departments.map(dept => ({
                ...dept,
                actualEmployees: deptMap[dept.name]?.count || 0,
                totalSalary: deptMap[dept.name]?.totalSalary || 0,
                budgetUtilization: dept.budget > 0 ? ((deptMap[dept.name]?.totalSalary || 0) / dept.budget * 100).toFixed(1) : 0
            }));
            
            res.json(enhancedDepartments);
        });
    });
});

// Export payroll data (CSV format)
app.get('/api/reports/export', authenticateToken, (req, res) => {
    const { department, status } = req.query;
    
    let query = 'SELECT * FROM employees WHERE 1=1';
    let params = [];
    
    if (department && department !== 'All') {
        query += ' AND dept = ?';
        params.push(department);
    }
    
    if (status && status !== 'All') {
        query += ' AND status = ?';
        params.push(status);
    }
    
    db.query(query, params, (err, employees) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        const exportData = employees.map(emp => {
            const calc = calculateSalary(emp.salary);
            return {
                Name: emp.name,
                Department: emp.dept,
                Role: emp.role,
                Status: emp.status,
                'Gross Salary (RWF)': calc.gross,
                'NSSF (3%)': calc.nssf,
                'PAYE (15%)': calc.paye,
                'Net Pay (RWF)': calc.net
            };
        });
        
        res.json(exportData);
    });
});

// ==================== DASHBOARD STATS ====================

// Get dashboard statistics
app.get('/api/dashboard/stats', authenticateToken, (req, res) => {
    const stats = {};
    
    // Get employee stats
    db.query('SELECT COUNT(*) as total, SUM(CASE WHEN status = "Active" THEN 1 ELSE 0 END) as active, SUM(CASE WHEN status = "On Leave" THEN 1 ELSE 0 END) as onLeave, SUM(CASE WHEN status = "Terminated" THEN 1 ELSE 0 END) as terminated FROM employees', (err, empResults) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        stats.employees = empResults[0];
        
        // Get department stats
        db.query('SELECT COUNT(*) as total FROM departments', (err, deptResults) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            
            stats.departments = deptResults[0];
            
            // Get payroll summary
            db.query('SELECT SUM(salary) as totalPayroll FROM employees WHERE status = "Active"', (err, payrollResults) => {
                if (err) return res.status(500).json({ error: 'Database error' });
                
                const totalGross = payrollResults[0].totalPayroll || 0;
                const totalNSSF = Math.round(totalGross * 0.03);
                const totalPAYE = Math.round((totalGross - totalNSSF) * 0.15);
                const totalNet = Math.round(totalGross - totalNSSF - totalPAYE);
                
                stats.payroll = {
                    totalGross: Math.round(totalGross),
                    totalNSSF,
                    totalPAYE,
                    totalNet
                };
                
                res.json(stats);
            });
        });
    });
});

// ==================== SERVER START ====================
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📋 API endpoints available:`);
    console.log(`   POST   /api/auth/login`);
    console.log(`   POST   /api/auth/register`);
    console.log(`   POST   /api/auth/logout`);
    console.log(`   GET    /api/employees`);
    console.log(`   CRUD   /api/employees/:id`);
    console.log(`   GET    /api/departments`);
    console.log(`   GET    /api/salary/all`);
    console.log(`   POST   /api/salary/process`);
    console.log(`   GET    /api/reports/payroll-summary`);
    console.log(`   GET    /api/dashboard/stats`);
});