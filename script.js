/* ============================================
   PORTFOLIO - SCRIPT JAVASCRIPT
   ============================================ */

// Smooth scrolling for anchor links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const href = this.getAttribute('href');
        if (href !== '#') {
            e.preventDefault();
            const element = document.querySelector(href);
            if (element) {
                element.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        }
    });
});

// Add scroll animation for cards on load
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -100px 0px'
};

const observer = new IntersectionObserver(function(entries) {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

document.querySelectorAll('.skill-card, .project-card').forEach(card => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(20px)';
    card.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
    observer.observe(card);
});

// Active navigation link
window.addEventListener('scroll', () => {
    const sections = document.querySelectorAll('section[id]');
    const navLinks = document.querySelectorAll('nav a[href^="#"]');

    let current = '';
    sections.forEach(section => {
        const sectionTop = section.offsetTop;
        if (window.scrollY >= sectionTop - 200) {
            current = section.getAttribute('id');
        }
    });

    navLinks.forEach(link => {
        link.style.color = 'var(--color-text)';
        if (current && link.getAttribute('href') === '#' + current) {
            link.style.color = 'var(--color-accent)';
        }
    });
});

// LIGHTBOX + NAVIGATION SUR LES IMAGES DU CAROUSEL
document.addEventListener('DOMContentLoaded', function () {
    const carouselImages = Array.from(document.querySelectorAll('.carousel-slide img'));
    const lightbox = document.getElementById('img-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const btnPrev = document.querySelector('.lightbox-prev');
    const btnNext = document.querySelector('.lightbox-next');
    const backdrop = document.querySelector('.lightbox-backdrop');

    if (!carouselImages.length || !lightbox || !lightboxImg) return;

    let currentIndex = 0;

    function openLightbox(index) {
        currentIndex = index;
        lightboxImg.src = carouselImages[currentIndex].src;
        lightbox.style.display = 'flex';
        document.body.style.overflow = 'hidden'; // bloque le scroll
    }

    function closeLightbox() {
        lightbox.style.display = 'none';
        lightboxImg.src = '';
        document.body.style.overflow = ''; // réactive le scroll
    }

    function showPrev() {
        if (currentIndex > 0) {
            currentIndex--;
        } else {
            currentIndex = carouselImages.length - 1;
        }
        lightboxImg.src = carouselImages[currentIndex].src;
    }

    function showNext() {
        if (currentIndex < carouselImages.length - 1) {
            currentIndex++;
        } else {
            currentIndex = 0;
        }
        lightboxImg.src = carouselImages[currentIndex].src;
    }

    // OUVERTURE : clic sur image slider
    carouselImages.forEach((img, index) => {
        img.style.cursor = 'zoom-in';
        img.addEventListener('click', () => openLightbox(index));
    });

    // NAVIGATION : boutons prev/next
    btnPrev?.addEventListener('click', (e) => {
        e.stopPropagation();
        showPrev();
    });

    btnNext?.addEventListener('click', (e) => {
        e.stopPropagation();
        showNext();
    });

    // FERMETURE :
    // 1. Clic sur backdrop
    backdrop?.addEventListener('click', closeLightbox);

    // 2. Clic sur l'image ✅ NOUVEAU
    lightboxImg.addEventListener('click', closeLightbox);

    // 3. Touche Échap
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && lightbox.style.display === 'flex') {
            closeLightbox();
        }
    });
});

// ANIMATION COMPTEURS STATS
// Valeur finale lue dans data-target ; suffixe facultatif via data-suffix (ex. data-suffix="+").
function animateStat(stat) {
    const finalValue = parseInt(stat.dataset.target, 10);
    if (Number.isNaN(finalValue)) return;
    const suffix = stat.dataset.suffix || '';
    const duration = 2000; // 2 secondes
    let startTime = null;

    function updateCounter(timestamp) {
        if (!startTime) startTime = timestamp;
        const progress = Math.min((timestamp - startTime) / duration, 1);

        const currentValue = Math.floor(finalValue * easeOutQuart(progress));
        stat.textContent = currentValue + suffix;

        if (progress < 1) {
            requestAnimationFrame(updateCounter);
        }
    }

    requestAnimationFrame(updateCounter);
}

function easeOutQuart(t) {
    return 1 - (--t) * t * t * t;
}

// Observer pour déclencher l'animation au scroll (une seule fois par stat)
const statsObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('animate');
            const number = entry.target.querySelector('.stat-number');
            if (number) animateStat(number);
            statsObserver.unobserve(entry.target);
        }
    });
}, {
    threshold: 0.3,
    rootMargin: '0px 0px -100px 0px'
});

document.querySelectorAll('.stat').forEach(stat => {
    const number = stat.querySelector('.stat-number');
    // Si data-target est absent, on le fixe une seule fois depuis le texte initial
    if (number && !number.dataset.target) {
        number.dataset.target = parseInt(number.textContent, 10);
    }
    statsObserver.observe(stat);
});
