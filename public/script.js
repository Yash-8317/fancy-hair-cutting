// Navbar background on scroll
window.addEventListener("scroll", function() {
    const nav = document.querySelector("nav");
    if (window.scrollY > 50) {
        nav.classList.add("scrolled");
    } else {
        nav.classList.remove("scrolled");
    }
});


// Smooth scroll
document.querySelectorAll("nav a").forEach(anchor => {
    anchor.addEventListener("click", function(e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute("href"));
        target.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
});


/* ===== SALON LOCATION ===== */
const shopLat = 16.7003554;
const shopLng = 74.2613987;

const form = document.getElementById("bookingForm");
const message = document.getElementById("successMessage");
const submitBtn = form.querySelector("button");

let userInsideSalon = false;
let gpsActive = false;

/* ===== DISTANCE FUNCTION ===== */
function getDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = x => x * Math.PI / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat/2)*Math.sin(dLat/2) +
        Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon/2)*Math.sin(dLon/2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}


/* ===== LIVE GPS TRACKING (STABLE METHOD) ===== */
function startGPS() {

    if (!navigator.geolocation) {
        message.innerText = "Location not supported.";
        return;
    }

    navigator.geolocation.watchPosition(
        function(position) {

            gpsActive = true;

            const userLat = position.coords.latitude;
            const userLng = position.coords.longitude;
            const distance = getDistance(userLat, userLng, shopLat, shopLng);

            console.log("Distance:", distance);

            if (distance <= 300) {
                userInsideSalon = true;
                message.style.color = "green";
                message.innerText = "✔ Location verified. You can book.";
            } else {
                userInsideSalon = false;
                message.style.color = "orange";
                message.innerText = "Please come inside salon area.";
            }

        },
        function(error) {

            gpsActive = false;
            userInsideSalon = false;

            if (error.code === 1) {
                message.innerText = "Location permission denied.";
            } else if (error.code === 2) {
                message.innerText = "Location unavailable. Move near window.";
            } else if (error.code === 3) {
                message.innerText = "Location timeout. Retrying...";
            }

            message.style.color = "orange";

        },
        {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 10000
        }
    );
}

/* Start GPS immediately */
startGPS();
/* ===== STRICT DATE & TIME CONTROL (CORRECTED) ===== */

const dateInput = document.querySelector("input[name='date']");
const timeInput = document.querySelector("input[name='time']");

function updateDateAndTime() {

    const now = new Date();

    // ---- FIX 1: Always force today's date correctly ----
    const todayStr = now.toISOString().split("T")[0];

    dateInput.min = todayStr;
    dateInput.max = todayStr;
    dateInput.value = todayStr;

    // ---- FIX 2: Allow only next 5 minutes window ----

    let currentHour = now.getHours();
    let currentMinute = now.getMinutes();

    // Minimum = next minute
    let minMinute = currentMinute + 1;
    let maxMinute = currentMinute + 5;

    // Handle minute overflow
    if (minMinute >= 60) {
        minMinute -= 60;
        currentHour += 1;
    }

    if (maxMinute >= 60) {
        maxMinute -= 60;
    }

    const minTime = `${currentHour.toString().padStart(2,"0")}:${minMinute.toString().padStart(2,"0")}`;
    const maxTime = `${currentHour.toString().padStart(2,"0")}:${maxMinute.toString().padStart(2,"0")}`;

    timeInput.min = minTime;
    timeInput.max = maxTime;

    // If user selected invalid time → auto correct
    if (timeInput.value < minTime || timeInput.value > maxTime) {
        timeInput.value = minTime;
    }
}

// Run immediately
updateDateAndTime();

// Update every 20 seconds
setInterval(updateDateAndTime, 20000);

/* ===== SAFE BOOKING SUBMIT ===== */
form.addEventListener("submit", async function(e) {
    e.preventDefault();

    const name = form.querySelector("input[name='name']").value;
    const phone = form.querySelector("input[name='phone']").value;
    const service = form.querySelector("select[name='service']").value;
    const date = form.querySelector("input[name='date']").value;
    const time = form.querySelector("input[name='time']").value;

    // 🔹 GPS Validation
    if (!gpsActive) {
        showModal("Waiting for GPS. Please allow location.");
        return;
    }

    if (!userInsideSalon) {
        showModal("You must be near salon to book.");
        return;
    }

    // 🔹 Phone Validation
    const phoneRegex = /^[789][0-9]{9}$/;
    if (!phoneRegex.test(phone)) {
        alert("Enter valid 10-digit mobile number starting with 9, 8, or 7");
        return;
    }

    // 🔹 Date Validation (Only Today)
    // Final strict validation
    const selectedDate = dateInput.value;
    const selectedTime = timeInput.value;

    const nowCheck = new Date();

    const todayCheck = nowCheck.toISOString().split("T")[0];

    let checkHour = nowCheck.getHours();
    let checkMinute = nowCheck.getMinutes();

    let minAllowed = checkMinute + 1;
    let maxAllowed = checkMinute + 5;

    if (minAllowed >= 60) {
        minAllowed -= 60;
        checkHour += 1;
    }

    if (maxAllowed >= 60) {
        maxAllowed -= 60;
    }

    const minAllowedTime = `${checkHour.toString().padStart(2,"0")}:${minAllowed.toString().padStart(2,"0")}`;
    const maxAllowedTime = `${checkHour.toString().padStart(2,"0")}:${maxAllowed.toString().padStart(2,"0")}`;

    if (selectedDate !== todayCheck) {
        showModal("Only today's booking allowed.");
        return;
    }

    if (selectedTime < minAllowedTime || selectedTime > maxAllowedTime) {
        showModal("Booking allowed only within next 5 minutes.");
        return;
    }

    // ✅ ALL VALIDATIONS PASSED → NOW SEND REQUEST
    submitBtn.disabled = true;
    document.getElementById("loadingScreen").style.display = "flex";

    try {
        const response = await fetch("/book", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, phone, service, date, time })
        });

        const result = await response.json();

        if (!response.ok) {
            showModal(result.message);
            submitBtn.disabled = false;
            submitBtn.innerText = "Confirm Booking";
            return;
        }

        message.style.color = "green";
        message.innerText = `✔ Booking Confirmed at ${result.adjustedTime}`;

        // redirect to success page
        setTimeout(() => {
            window.location.href =
            `success.html?name=${encodeURIComponent(name)}&service=${encodeURIComponent(service)}&date=${encodeURIComponent(date)}&time=${encodeURIComponent(result.adjustedTime)}`;
        }, 1200);

        form.reset();
        submitBtn.innerText = "Confirm Booking";
        submitBtn.disabled = false;

    } catch (err) {
        showModal("Network issue. Try again.");
        submitBtn.disabled = false;
        submitBtn.innerText = "Confirm Booking";
       
    }
    
});


/* ===== SCROLL REVEAL SCRIPT ===== */
const sections = document.querySelectorAll(".reveal");

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add("active");
        }
    });
}, {
    threshold: 0.15
});

sections.forEach(section => {
    observer.observe(section);
});

const wrapper = document.querySelector(".services-wrapper");

if (wrapper) {
    let isDown = false;
    let startX;
    let scrollLeft;

    wrapper.addEventListener("mousedown", (e) => {
        isDown = true;
        startX = e.pageX - wrapper.offsetLeft;
        scrollLeft = wrapper.scrollLeft;
    });

    wrapper.addEventListener("mouseleave", () => {
        isDown = false;
    });

    wrapper.addEventListener("mouseup", () => {
        isDown = false;
    });

    wrapper.addEventListener("mousemove", (e) => {
        if (!isDown) return;
        e.preventDefault();
        const x = e.pageX - wrapper.offsetLeft;
        const walk = (x - startX) * 2;
        wrapper.scrollLeft = scrollLeft - walk;
    });
}
const track = document.querySelector(".services-track");

if (track) {
    track.innerHTML += track.innerHTML;

    let scrollSpeed = 0.5;
    let position = 0;

    function autoScroll() {
        position += scrollSpeed;

        if (position >= track.scrollWidth / 2) {
            position = 0;
        }

        track.style.transform = `translateX(-${position}px)`;
        requestAnimationFrame(autoScroll);
    }

    autoScroll();
}
function showModal(messageText) {
    document.getElementById("modalMessage").innerHTML = messageText;
    document.getElementById("customModal").style.display = "flex";
}

function closeModal() {
    document.getElementById("customModal").style.display = "none";
}
window.addEventListener("pageshow", function () {
    const loader = document.getElementById("loadingScreen");
    if (loader) {
        loader.style.display = "none";
    }
});
setTimeout(() => {
    const loader = document.getElementById("loadingScreen");
    if(loader){
        loader.style.display = "none";
    }
}, 5000);