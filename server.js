
require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Supabase Client Setup
const supabaseUrl = process.env.SUPABASE_URL || 'https://vuqwxirmnfwasunkqxxq.supabase.co';
const supabaseKey = process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1cXd4aXJtbmZ3YXN1bmtxeHhxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjU0NzQyNzksImV4cCI6MjA4MTA1MDI3OX0.v6Fw8xQanL4NTxyPJDc8o0XUOYeIsNpkynu7J81d268';
const supabase = createClient(supabaseUrl, supabaseKey);

// ==================== VEHICLE ROUTES ====================

// Get All Vehicles
app.get('/api/vehicles', async (req, res) => {
    const { data, error } = await supabase
        .from('vehicle')
        .select('*')
        .order('vehicle_id');

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Register Vehicle
app.post('/api/vehicles', async (req, res) => {
    const { vehicle_type, model, daily_rate } = req.body;

    const { data, error } = await supabase
        .rpc('register_vehicle', {
            p_vehicle_type: vehicle_type,
            p_model: model,
            p_daily_rate: daily_rate
        });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Vehicle registered', id: data });
});

// Update Vehicle
app.put('/api/vehicles/:id', async (req, res) => {
    const { id } = req.params;
    const { vehicle_type, model, daily_rate, status } = req.body;

    const { data, error } = await supabase
        .from('vehicle')
        .update({ vehicle_type, model, daily_rate, status })
        .eq('vehicle_id', id)
        .select()
        .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Delete Vehicle
app.delete('/api/vehicles/:id', async (req, res) => {
    const { id } = req.params;

    // Check if vehicle has active rentals
    const { data: activeRentals } = await supabase
        .from('rental')
        .select('rental_id')
        .eq('vehicle_id', id)
        .is('actual_return', null);

    if (activeRentals && activeRentals.length > 0) {
        return res.status(400).json({ error: 'Cannot delete vehicle with active rentals' });
    }

    const { error } = await supabase
        .from('vehicle')
        .delete()
        .eq('vehicle_id', id);

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Vehicle deleted successfully' });
});

// ==================== CUSTOMER ROUTES ====================

// Get All Customers
app.get('/api/customers', async (req, res) => {
    const { data, error } = await supabase
        .from('customer')
        .select('*')
        .order('customer_id');

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Create Customer
app.post('/api/customers', async (req, res) => {
    const { name, phone, email } = req.body;

    const { data, error } = await supabase
        .from('customer')
        .insert([{ name, phone, email, status: 'ACTIVE' }])
        .select()
        .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Customer created', customer: data });
});

// Update Customer
app.put('/api/customers/:id', async (req, res) => {
    const { id } = req.params;
    const { name, phone, email } = req.body;

    const { data, error } = await supabase
        .from('customer')
        .update({ name, phone, email })
        .eq('customer_id', id)
        .select()
        .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Blacklist Customer
app.patch('/api/customers/:id/blacklist', async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('customer')
        .update({ status: 'BLACKLISTED' })
        .eq('customer_id', id)
        .select()
        .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Customer blacklisted', customer: data });
});

// Restore Customer (remove from blacklist)
app.patch('/api/customers/:id/restore', async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('customer')
        .update({ status: 'ACTIVE' })
        .eq('customer_id', id)
        .select()
        .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Customer restored', customer: data });
});

// ==================== RENTAL ROUTES ====================

// Get All Rentals
app.get('/api/rentals', async (req, res) => {
    const { data, error } = await supabase
        .from('rental')
        .select(`
            rental_id,
            start_date,
            end_date,
            actual_return,
            total_amount,
            penalty,
            rental_status,
            vehicle:vehicle_id (vehicle_id, model, vehicle_type, daily_rate),
            customer:customer_id (customer_id, name, phone, email)
        `)
        .order('rental_id', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Get Active Rentals
app.get('/api/rentals/active', async (req, res) => {
    const { data, error } = await supabase
        .from('rental')
        .select(`
            rental_id,
            start_date,
            end_date,
            total_amount,
            vehicle:vehicle_id (vehicle_id, model, vehicle_type, daily_rate),
            customer:customer_id (customer_id, name, phone)
        `)
        .is('actual_return', null)
        .eq('rental_status', 'ONGOING');

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Create Rental
app.post('/api/rentals', async (req, res) => {
    const { customer_id, vehicle_id, start_date, end_date } = req.body;

    const { data, error } = await supabase
        .rpc('rent_vehicle', {
            p_customer_id: customer_id,
            p_vehicle_id: vehicle_id,
            p_start_date: start_date,
            p_end_date: end_date
        });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ message: 'Rental created', rental_id: data });
});

// Return Vehicle
app.post('/api/rentals/:id/return', async (req, res) => {
    const rental_id = req.params.id;

    const { data, error } = await supabase
        .rpc('return_vehicle', {
            p_rental_id: parseInt(rental_id)
        });

    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
});

// Calculate Penalty (preview without returning)
app.get('/api/rentals/:id/penalty', async (req, res) => {
    const rental_id = req.params.id;

    const { data, error } = await supabase
        .rpc('calculate_penalty', {
            p_rental_id: parseInt(rental_id)
        });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ rental_id: parseInt(rental_id), penalty: data });
});

// ==================== STATISTICS ROUTES ====================

app.get('/api/stats', async (req, res) => {
    try {
        // Total Vehicles
        const { count: totalVehicles } = await supabase
            .from('vehicle')
            .select('*', { count: 'exact', head: true });

        // Available Vehicles
        const { count: availableVehicles } = await supabase
            .from('vehicle')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'AVAILABLE');

        // Total Customers
        const { count: totalCustomers } = await supabase
            .from('customer')
            .select('*', { count: 'exact', head: true });

        // Active Rentals
        const { count: activeRentals } = await supabase
            .from('rental')
            .select('*', { count: 'exact', head: true })
            .eq('rental_status', 'ONGOING');

        // Overdue Rentals (end_date < now and no actual_return)
        const { data: overdueData } = await supabase
            .from('rental')
            .select('rental_id')
            .is('actual_return', null)
            .lt('end_date', new Date().toISOString());

        const overdueRentals = overdueData ? overdueData.length : 0;

        // Total Revenue
        const { data: revenueData } = await supabase
            .from('rental')
            .select('total_amount')
            .eq('rental_status', 'COMPLETED');

        const totalRevenue = revenueData
            ? revenueData.reduce((sum, r) => sum + (r.total_amount || 0), 0)
            : 0;

        res.json({
            totalVehicles: totalVehicles || 0,
            availableVehicles: availableVehicles || 0,
            totalCustomers: totalCustomers || 0,
            activeRentals: activeRentals || 0,
            overdueRentals,
            totalRevenue
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Start Server
app.listen(port, () => {
    console.log(`🚗 Vehicle Rental Server running on http://localhost:${port}`);
});
