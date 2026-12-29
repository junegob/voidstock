<script lang="ts" module>
	const paths = {
		jaws: 'M4 7c5 4.500 11 4.500 16 0v10c-5-4.500-11-4.500-16 0zM9 9.800v4.400M15 9.800v4.400',
		relic: 'M12 3l6 5-2 10-4 3-4-3-2-10zM6 8l6 4 6-4M12 12v9',
		clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2',
		search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.500 15.500L20 20',
		undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H9',
		tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01',
		swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
		target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
		star: 'M12 4l2.500 5 5.500.8-4 3.900.9 5.500-4.900-2.600-4.900 2.600.9-5.500-4-3.900 5.500-.8z',
		hammer: 'M5 19l8-8M10 5l9 9-2.500 2.500-9-9zM14 4l6 6',
		layers: 'M12 4l8 4.500-8 4.500-8-4.500zM4 13l8 4.500 8-4.500',
		external: 'M13 5h6v6M19 5l-9 9M16 14v5H5V8h5',
		home: 'M4 11l8-7 8 7M6 10v10h12V10',
		wave: 'M4 14c2.500-6 5-6 8 0s5.500 6 8 0M4 8c2.500-4 5-4 8 0s5.500 4 8 0',
		list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
		groups: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z',
		jobs: 'M19 4l-9.500 9.500M19 4h-4M19 4v4M7 11l6 6M9 15l-4 4M4 17l3 3',
		plus: 'M12 5v14M5 12h14',
		minus: 'M5 12h14',
		menu: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16',
		bars: 'M4 7h16M4 12h16M4 17h16',
		moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
		sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400',
		calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4',
		sliders: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5',
		key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l8-8M16 7l3 3',
		link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
		copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
		check: 'M5 12.500l4.500 4.500L19 7.500',
		chart: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
		bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
		chevron: 'M6 9l6 6 6-6',
		up: 'M12 19V5M6 11l6-6 6 6',
		down: 'M12 5v14M6 13l6 6 6-6',
		cross: 'M6 6l12 12M18 6L6 18',
		download: 'M12 4v11M7 10.500l5 5 5-5M5 20h14',
		pin: 'M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6',
		gear: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
		refresh: 'M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4.500V9h4.500M4 13a8 8 0 0 0 14.500 3.500L20 15M20 19.500V15h-4.500',
		person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20c.7-3.500 3.700-5 7.500-5s6.800 1.500 7.500 5',
		leave: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9'
	};
	export type IconName = keyof typeof paths;
</script>

<script lang="ts">
	let { name }: { name: IconName } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>

<style>
	svg { flex: none; display: block; width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
</style>
