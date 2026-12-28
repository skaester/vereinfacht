{{-- The web application keeps the choice in a cookie, which other ports of the same address can read --}}
<script>
    (() => {
        const read = () => {
            const theme = document.cookie.match(/(?:^|; )theme=(light|dark|system)/)
            if (theme) localStorage.setItem('filament:theme:mode', theme[1])
        }
        read()
        window.addEventListener('theme-changed', (event) => {
            document.cookie = `theme=${event.detail}; path=/; max-age=31536000; samesite=lax`
        })
    })()
</script>
