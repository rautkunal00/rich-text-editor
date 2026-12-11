// Code copied from an editor such as VS Code / Notepad++ arrives as HTML wrapped in <pre>/<div> AND as plain text.
// The editor should paste it as text (no formatting), keeping indentation.
function fibonacci(n) {
	if (n < 2) return n;            // tab-indented
    return fibonacci(n - 1) + fibonacci(n - 2);   // space-indented
}

const html = '<div class="x">not a real element</div>';
const re = /<script>.*<\/script>/gi;
console.log(`fib(10) = ${fibonacci(10)}`, html, re);
