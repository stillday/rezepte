import net from 'node:net';

// Erkennt alles, was keine echte Internet-Adresse ist — Schutz vor SSRF beim Link-Import
// (verhindert Zugriff auf z.B. 169.254.169.254 Cloud-Metadata, localhost oder das Docker-Netz).
const gesperrt = new net.BlockList();
for (const [adresse, bits] of [
	['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
	['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
	['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
] as const) gesperrt.addSubnet(adresse, bits, 'ipv4');
for (const [adresse, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) gesperrt.addSubnet(adresse, bits, 'ipv6');
// IPv6: nur der global vergebene Bereich ist erlaubt (schließt ::1, fc00::, fe80::, 64:ff9b:: aus)
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

export function isPrivateIp(ip: string): boolean {
	// IPv4-mapped IPv6 (::ffff:1.2.3.4) auf die v4-Adresse reduzieren
	const adresse = ip.replace(/^::ffff:(?=\d+\.)/i, '');
	const v = net.isIP(adresse);
	if (v === 4) return gesperrt.check(adresse, 'ipv4');
	if (v === 6) return !global6.check(adresse, 'ipv6') || gesperrt.check(adresse, 'ipv6');
	return true;
}
