const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const Booking = require("./models/booking"); // Capital B

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static("public"));

mongoose.connect(process.env.MONGO_URI)
.then(() => console.log("MongoDB connected"))
.catch(err => console.log(err));
app.get("/", (req, res) => {
    res.sendFile(__dirname + "/public/index.html");
});

// CREATE BOOKING
app.post("/book", async (req, res) => {
    const { name, phone, service, date, time } = req.body;
        // ================= BACKEND VALIDATION =================

    if (!name || !phone || !service || !date || !time) {
        return res.status(400).json({
            message: "All fields are required."
        });
    }

    // Name validation
    if (name.trim().length < 2) {
        return res.status(400).json({
            message: "Name must be at least 2 characters."
        });
    }

    // Phone validation (10 digits only)
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(phone.trim())) {
        return res.status(400).json({
            message: "Phone number must be 10 digits."
        });
    }

    // Service validation
    const validServices = ["Haircut", "Beard Trim", "Facial", "Hair Spa"];
    if (!validServices.includes(service)) {
        return res.status(400).json({
            message: "Invalid service selected."
        });
    }

    // Date validation (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
        return res.status(400).json({
            message: "Invalid date format."
        });
    }

    // Time validation (HH:MM)
    const timeRegex = /^\d{2}:\d{2}$/;
    if (!timeRegex.test(time)) {
        return res.status(400).json({
            message: "Invalid time format."
        });
    }

    // ========================================================

    const prices = {
        "Haircut": 200,
        "Beard Trim": 100,
        "Facial": 600,
        "Hair Spa": 800
    };

    // 🔴 BLOCK ONLY IF name + phone + service + date are SAME
    const existingBooking = await Booking.findOne({
        name: name.trim(),
        phone: phone.trim(),
        service: service,
        date: date
    });

    

    if (existingBooking) {
        return res.status(400).json({
            message: `
    English:        
    You have already booked ${service} at ${existingBooking.time} on ${date}.

    Marathi:
    तुम्ही ${date} रोजी ${existingBooking.time} ला ${service} साठी आधीच अपॉइंटमेंट घेतली आहे.

    Hindi:
    आपने ${date} को ${existingBooking.time} पर ${service} के लिए पहले से अपॉइंटमेंट बुक किया है।
            `
        });
    }


    // 🔵 2️⃣ AUTO SHIFT TIME IF SAME SLOT EXISTS

    function addOneMinute(timeStr) {
        const [hour, minute] = timeStr.split(":").map(Number);

        let tempDate = new Date();
        tempDate.setHours(hour);
        tempDate.setMinutes(minute + 1);

        const newHour = String(tempDate.getHours()).padStart(2, "0");
        const newMinute = String(tempDate.getMinutes()).padStart(2, "0");

        return `${newHour}:${newMinute}`;
    }

    let finalTime = time;

    let timeConflict = await Booking.findOne({
        date: date,
        time: finalTime
    });

    while (timeConflict) {
        finalTime = addOneMinute(finalTime);

        timeConflict = await Booking.findOne({
            date: date,
            time: finalTime
        });
    }


    // 🟢 SAVE BOOKING WITH FINAL TIME
    const booking = new Booking({
        name,
        phone,
        service,
        price: prices[service],
        date,
        time: finalTime,
        reminderSent: false
    });

    await booking.save();

    res.json({
        message: "Booking saved",
        adjustedTime: finalTime
    });
});

// GET ALL BOOKINGS
app.get("/bookings", async (req, res) => {
    const bookings = await Booking.find();
    res.json(bookings);
});

// SEARCH BOOKINGS
app.get("/bookings/search", async (req, res) => {
    const { query, type } = req.query;

    let filter = {};

    if (query) {
        filter.$or = [
            { name: { $regex: query, $options: "i" } },
            { phone: { $regex: query, $options: "i" } }
        ];
    }

    if (type === "regular") filter.isRegular = true;
    if (type === "new") filter.isRegular = false;

    const bookings = await Booking.find(filter);
    res.json(bookings);
});

// UPDATE REGULAR STATUS
app.put("/bookings/:id/regular", async (req, res) => {
    const { isRegular } = req.body;
    await Booking.findByIdAndUpdate(req.params.id, { isRegular });
    res.json({ message: "Updated" });
});

// REVENUE AGGREGATION
app.get("/revenue", async (req, res) => {
    const { filter } = req.query;

    let startDate = new Date();

    if (filter === "day") startDate.setHours(0,0,0,0);
    else if (filter === "week") startDate.setDate(startDate.getDate() - 7);
    else if (filter === "month") startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    else if (filter === "year") startDate = new Date(startDate.getFullYear(), 0, 1);

    const revenue = await Booking.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
            $group: {
                _id: "$service",
                totalRevenue: { $sum: "$price" }
            }
        }
    ]);

    res.json(revenue);
});

// SERVICE USAGE
app.get("/services-usage", async (req, res) => {
    const { filter } = req.query;

    let startDate = new Date();

    if (filter === "day") startDate.setHours(0,0,0,0);
    else if (filter === "week") startDate.setDate(startDate.getDate() - 7);
    else if (filter === "month") startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    else if (filter === "year") startDate = new Date(startDate.getFullYear(), 0, 1);

    const usage = await Booking.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
            $group: {
                _id: "$service",
                count: { $sum: 1 }
            }
        }
    ]);

    res.json(usage);
});
// DELETE BOOKING
app.delete("/bookings/:id", async (req, res) => {
    await Booking.findByIdAndDelete(req.params.id);
    res.json({ message: "Booking deleted" });
});
// ================= REMINDER ROUTES =================

app.get("/reminders", async (req, res) => {

    const customers = await Booking.aggregate([
        { $sort: { createdAt: -1 } },
        {
            $group: {
                _id: "$phone",
                name: { $first: "$name" },
                phone: { $first: "$phone" },
                lastVisitDate: { $first: "$date" },
                lastReminderSentAt: { $first: "$lastReminderSentAt" }
            }
        }
    ]);

    const dueCustomers = customers.filter(customer => {

        // parse date manually to avoid timezone problems
        const [year, month, day] = customer.lastVisitDate.split("-");

        const lastVisit = new Date(
            parseInt(year),
            parseInt(month) - 1,
            parseInt(day)
        );

        const reminderDate = new Date(lastVisit);
        reminderDate.setMonth(reminderDate.getMonth() + 1);

        const todayDate = new Date();
        todayDate.setHours(0,0,0,0);
        

        const alreadyRemindedAfterLastVisit =
            customer.lastReminderSentAt &&
            new Date(customer.lastReminderSentAt) > lastVisit;

        return reminderDate <= todayDate && !alreadyRemindedAfterLastVisit;
    });
        
        res.json(dueCustomers);  // 🔥 return raw aggregation
    });


app.post("/reminder-sent/:phone", async (req, res) => {

    await Booking.updateMany(
        { phone: req.params.phone },
        { lastReminderSentAt: new Date() }
    );

    res.json({ message: "Reminder marked as sent" });
});

// TODAY DETAILED REPORT
app.get("/today-details", async (req, res) => {

    const start = new Date();
    start.setHours(0,0,0,0);

    const end = new Date();
    end.setHours(23,59,59,999);

    // Get today's bookings
    const todayBookings = await Booking.find({
        createdAt: { $gte: start, $lte: end }
    });

    const totalRevenue = todayBookings.reduce((sum, b) => sum + b.price, 0);
    const totalBookings = todayBookings.length;

    // Get all bookings to calculate new/repeat customers
    const allBookings = await Booking.find();

    const phoneCount = {};
    allBookings.forEach(b => {
        phoneCount[b.phone] = (phoneCount[b.phone] || 0) + 1;
    });

    let newCustomers = 0;
    let repeatCustomers = 0;

    todayBookings.forEach(b => {
        if (phoneCount[b.phone] > 1) repeatCustomers++;
        else newCustomers++;
    });

    res.json({
        totalRevenue,
        totalBookings,
        newCustomers,
        repeatCustomers,
        customers: todayBookings
    });
});
// WEEK DETAILS
app.get("/week-details", async (req, res) => {

    const now = new Date();
    const last7 = new Date();
    last7.setDate(now.getDate() - 7);

    const bookings = await Booking.find({
        createdAt: { $gte: last7 }
    });

    sendDetailedReport(bookings, res);
});

// MONTH DETAILS
app.get("/month-details", async (req, res) => {

    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    const bookings = await Booking.find({
        createdAt: { $gte: firstDay }
    });

    sendDetailedReport(bookings, res);
});

// YEAR DETAILS
app.get("/year-details", async (req, res) => {

    const now = new Date();
    const firstDay = new Date(now.getFullYear(), 0, 1);

    const bookings = await Booking.find({
        createdAt: { $gte: firstDay }
    });

    sendDetailedReport(bookings, res);
});

// COMMON FUNCTION
function sendDetailedReport(bookings, res) {

    let totalRevenue = 0;
    let phoneCount = {};
    let uniquePhones = new Set();

    bookings.forEach(b => {
        totalRevenue += b.price;
        uniquePhones.add(b.phone);
        phoneCount[b.phone] = (phoneCount[b.phone] || 0) + 1;
    });

    let repeatCustomers = 0;
    let newCustomers = 0;

    Object.values(phoneCount).forEach(count => {
        if (count > 1) repeatCustomers++;
        else newCustomers++;
    });

    res.json({
        totalRevenue,
        totalBookings: bookings.length,
        newCustomers,
        repeatCustomers,
        customers: bookings
    });
}

app.get("/daily-details", async (req, res) => {

    const dateStr = req.query.date;

    if (!dateStr) {
        return res.json({
            customers: [],
            totalRevenue: 0,
            totalBookings: 0,
            newCustomers: 0,
            repeatCustomers: 0
        });
    }

    const start = new Date(dateStr + "T00:00:00");
    const end = new Date(dateStr + "T23:59:59");

    const bookings = await Booking.find({
        createdAt: {
            $gte: start,
            $lte: end
        }
    });

    let totalRevenue = 0;
    let phoneCount = {};

    bookings.forEach(b => {
        totalRevenue += b.price;
        phoneCount[b.phone] = (phoneCount[b.phone] || 0) + 1;
    });

    const newCustomers = bookings.filter(b => phoneCount[b.phone] === 1).length;
    const repeatCustomers = bookings.length - newCustomers;

    res.json({
        customers: bookings,
        totalRevenue,
        totalBookings: bookings.length,
        newCustomers,
        repeatCustomers
    });
});






// START SERVER (ALWAYS LAST)
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("Server running on port " + PORT);
});