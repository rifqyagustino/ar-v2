/**
 * ar.js - AR Scanner Logic
 * Handles marker detection events, info panel display,
 * and automatic model size normalization.
 */

// ===========================
// Custom A-Frame component: normalize-model
// Automatically scales any loaded GLTF model so that
// its largest dimension fits within `targetSize` units.
// This ensures ALL models appear the same visual size.
// ===========================
AFRAME.registerComponent('normalize-model', {
    schema: {
        targetSize: { type: 'number', default: 0.6 }
    },

    init: function () {
        this.el.addEventListener('model-loaded', () => {
            const mesh = this.el.getObject3D('mesh');
            if (!mesh) return;

            // Calculate bounding box of the loaded model
            const box = new THREE.Box3().setFromObject(mesh);
            const size = new THREE.Vector3();
            box.getSize(size);

            // Find the largest dimension
            const maxDim = Math.max(size.x, size.y, size.z);
            if (maxDim === 0) return;

            // Calculate uniform scale factor
            const scaleFactor = this.data.targetSize / maxDim;

            // Apply scale
            this.el.setAttribute('scale', `${scaleFactor} ${scaleFactor} ${scaleFactor}`);

            // Center the model on the marker
            const center = new THREE.Vector3();
            box.getCenter(center);
            mesh.position.sub(center);
            mesh.position.y += (size.y * scaleFactor) / 2 / scaleFactor;

            console.log(`📐 Normalized model: maxDim=${maxDim.toFixed(2)}, scale=${scaleFactor.toFixed(4)}`);
        });
    }
});

// ===========================
// Custom A-Frame component: gesture-rotate
// One finger drag on screen = rotate model on Y axis
// ===========================
AFRAME.registerComponent('gesture-rotate', {
    schema: {
        speed: { type: 'number', default: 3 }
    },

    init: function () {
        this.isMarkerVisible = false;
        this.lastX = 0;
        this.currentRotationY = 0;

        // Track marker visibility
        this.el.closest('a-marker').addEventListener('markerFound', () => {
            this.isMarkerVisible = true;
        });
        this.el.closest('a-marker').addEventListener('markerLost', () => {
            this.isMarkerVisible = false;
        });

        // Touch handlers on the canvas
        const canvas = this.el.sceneEl.canvas;

        this.onTouchStart = (e) => {
            if (e.touches.length === 1 && this.isMarkerVisible) {
                this.lastX = e.touches[0].clientX;
            }
        };

        this.onTouchMove = (e) => {
            if (e.touches.length === 1 && this.isMarkerVisible) {
                const deltaX = e.touches[0].clientX - this.lastX;
                this.lastX = e.touches[0].clientX;
                this.currentRotationY += deltaX * this.data.speed;
                this.el.setAttribute('rotation', `0 ${this.currentRotationY} 0`);
            }
        };

        // Wait for canvas to be ready
        if (canvas) {
            this._attachListeners(canvas);
        } else {
            this.el.sceneEl.addEventListener('render-target-loaded', () => {
                this._attachListeners(this.el.sceneEl.canvas);
            });
        }
    },

    _attachListeners: function (canvas) {
        canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
        canvas.addEventListener('touchmove', this.onTouchMove, { passive: true });
    }
});

// ===========================
// Custom A-Frame component: gesture-scale
// Two finger pinch on screen = scale model up/down
// ===========================
AFRAME.registerComponent('gesture-scale', {
    schema: {
        minScale: { type: 'number', default: 0.3 },
        maxScale: { type: 'number', default: 5 }
    },

    init: function () {
        this.isMarkerVisible = false;
        this.lastDistance = 0;
        this.scaleFactor = 1;
        this.initialScale = null;

        // Track marker visibility
        this.el.closest('a-marker').addEventListener('markerFound', () => {
            this.isMarkerVisible = true;
            // Capture current scale as base (after normalize-model sets it)
            if (!this.initialScale) {
                const s = this.el.getAttribute('scale');
                this.initialScale = { x: s.x, y: s.y, z: s.z };
            }
        });
        this.el.closest('a-marker').addEventListener('markerLost', () => {
            this.isMarkerVisible = false;
        });

        this.onTouchMove = (e) => {
            if (e.touches.length === 2 && this.isMarkerVisible && this.initialScale) {
                e.preventDefault();

                // Calculate distance between two fingers
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (this.lastDistance > 0) {
                    const delta = distance / this.lastDistance;
                    this.scaleFactor *= delta;
                    this.scaleFactor = Math.max(this.data.minScale, Math.min(this.data.maxScale, this.scaleFactor));

                    const newScale = {
                        x: this.initialScale.x * this.scaleFactor,
                        y: this.initialScale.y * this.scaleFactor,
                        z: this.initialScale.z * this.scaleFactor
                    };
                    this.el.setAttribute('scale', `${newScale.x} ${newScale.y} ${newScale.z}`);
                }

                this.lastDistance = distance;
            }
        };

        this.onTouchEnd = (e) => {
            if (e.touches.length < 2) {
                this.lastDistance = 0;
            }
        };

        // Wait for canvas to be ready
        const canvas = this.el.sceneEl.canvas;
        if (canvas) {
            this._attachListeners(canvas);
        } else {
            this.el.sceneEl.addEventListener('render-target-loaded', () => {
                this._attachListeners(this.el.sceneEl.canvas);
            });
        }
    },

    _attachListeners: function (canvas) {
        canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
        canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });
    }
});

// Site data for info panel
const siteData = {
    'ad-deir': {
        title: 'Ad-Deir Monastery',
        location: '📍 Petra, Yordania',
        desc: 'Biara megah yang dipahat dari tebing batu di kota kuno Petra. Dibangun pada abad ke-1 Masehi oleh bangsa Nabatea, Ad-Deir adalah salah satu monumen terbesar di Petra dengan tinggi 45 meter dan lebar 50 meter.'
    },
    'angkor-wat': {
        title: 'Angkor Wat',
        location: '📍 Siem Reap, Kamboja',
        desc: 'Kompleks candi Hindu-Buddha terbesar di dunia, dibangun pada awal abad ke-12 oleh Raja Suryavarman II. Angkor Wat mencakup area lebih dari 162 hektar dan menjadi simbol kebanggaan nasional Kamboja.'
    },
    'borobudur': {
        title: 'Candi Borobudur',
        location: '📍 Magelang, Indonesia',
        desc: 'Candi Buddha terbesar di dunia yang dibangun pada abad ke-9 oleh dinasti Sailendra. Memiliki 2.672 panel relief dan 504 arca Buddha. Borobudur adalah Situs Warisan Dunia UNESCO sejak 1991.'
    },
    'chichen-itza': {
        title: 'Chichen Itza',
        location: '📍 Yucatán, Meksiko',
        desc: 'Kota kuno peradaban Maya yang terkenal dengan Piramida Kukulkan (El Castillo). Piramida ini memiliki 365 anak tangga yang melambangkan hari dalam setahun. Dinobatkan sebagai Tujuh Keajaiban Dunia Baru pada 2007.'
    },
    'khertvisi': {
        title: 'Khertvisi Fortress',
        location: '📍 Samtskhe-Javakheti, Georgia',
        desc: 'Salah satu benteng tertua dan paling terawat di Georgia, dibangun pada abad ke-2 SM. Terletak di pertemuan sungai Mtkvari dan Paravani, benteng ini menyaksikan berbagai periode sejarah Georgia selama ribuan tahun.'
    },
    'pyramid': {
        title: 'Piramida Giza',
        location: '📍 Giza, Mesir',
        desc: 'Piramida Agung Giza adalah satu-satunya Keajaiban Dunia Kuno yang masih bertahan. Dibangun sekitar 2560 SM sebagai makam Firaun Khufu, dengan tinggi 146 meter dan terdiri dari sekitar 2,3 juta blok batu.'
    },
    'taj-mahal': {
        title: 'Taj Mahal',
        location: '📍 Agra, India',
        desc: 'Mahakarya arsitektur Mughal yang dibangun antara 1632-1653 oleh Kaisar Shah Jahan sebagai makam untuk istrinya, Mumtaz Mahal. Terbuat dari marmer putih dengan hiasan batu mulia dan kaligrafi Islam yang menakjubkan.'
    },
    'torre-pisa': {
        title: 'Menara Pisa',
        location: '📍 Pisa, Italia',
        desc: 'Menara lonceng Katedral Pisa yang terkenal karena kemiringannya. Pembangunannya dimulai tahun 1173 dan memakan waktu hampir 200 tahun. Menara ini miring sekitar 3,97 derajat dari posisi vertikal.'
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const infoPanel = document.getElementById('infoPanel');
    const infoTitle = document.getElementById('infoTitle');
    const infoLocation = document.getElementById('infoLocation');
    const infoDesc = document.getElementById('infoDesc');
    const scanHint = document.getElementById('scanHint');

    let activeMarker = null;

    // Attach events to all markers
    const markers = document.querySelectorAll('a-marker');

    markers.forEach(marker => {
        const siteKey = marker.getAttribute('data-site');

        marker.addEventListener('markerFound', () => {
            activeMarker = siteKey;
            const data = siteData[siteKey];

            if (data) {
                infoTitle.textContent = data.title;
                infoLocation.textContent = data.location;
                infoDesc.textContent = data.desc;
                infoPanel.classList.add('visible');
                scanHint.classList.add('hidden');
            }

            console.log(`✅ Marker detected: ${siteKey}`);
        });

        marker.addEventListener('markerLost', () => {
            if (activeMarker === siteKey) {
                activeMarker = null;
                infoPanel.classList.remove('visible');
                scanHint.classList.remove('hidden');
            }

            console.log(`❌ Marker lost: ${siteKey}`);
        });
    });
});
