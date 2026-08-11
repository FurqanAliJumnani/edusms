(function () {
    'use strict';

    const form        = document.getElementById('loginForm');
    const usernameEl  = document.getElementById('username');
    const passwordEl  = document.getElementById('password');
    const errorEl     = document.getElementById('loginError');
    const loginBtn    = document.getElementById('loginBtn');
    const btnText     = loginBtn.querySelector('.btn-text');
    const btnLoader   = loginBtn.querySelector('.btn-loader');
    const togglePwd   = document.getElementById('togglePassword');

    // --- Toggle password visibility ---
    togglePwd.addEventListener('click', function () {
        const type = passwordEl.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordEl.setAttribute('type', type);
        this.classList.toggle('visible');
    });

    // --- Form submission ---
    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        hideError();

        const username = usernameEl.value.trim();
        const password = passwordEl.value;

        if (!username || !password) {
            showError('Please enter both username and password.');
            return;
        }

        setLoading(true);

        try {
            const response = await fetch('php/login.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (data.success) {
                // Store admin info in sessionStorage for dashboard use
                sessionStorage.setItem('admin', JSON.stringify(data.admin));
                window.location.href = data.redirect || 'dashboard.html';
            } else {
                showError(data.message || 'Invalid username or password.');
                setLoading(false);
            }
        } catch (err) {
            showError('Connection error. Make sure XAMPP is running.');
            setLoading(false);
        }
    });

    function setLoading(loading) {
        loginBtn.disabled = loading;
        btnText.style.display  = loading ? 'none' : 'inline';
        btnLoader.style.display = loading ? 'inline-flex' : 'none';
    }

    function showError(msg) {
        errorEl.textContent = msg;
        errorEl.style.display = 'block';
    }

    function hideError() {
        errorEl.textContent = '';
        errorEl.style.display = 'none';
    }
})();
