import 'package:edunexa_mobile/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'merender tema Edunexa & 4 tab Bottom Nav tanpa overflow pada lebar 360px',
    (tester) async {
      // Simulasi layar Android minimum 360px (NFR-007 & design.md)
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        const ProviderScope(
          child: EdunexaApp(useGoogleFonts: false),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Halo, Murid Edunexa'), findsOneWidget);
      expect(find.text('Beranda'), findsOneWidget);
      expect(find.text('Materi'), findsWidgets);
      expect(find.text('Latihan'), findsWidgets);
      expect(find.text('Live Class'), findsWidgets);

      // Verifikasi touch target tombol CTA utama >= 48dp
      final ctaSize = tester.getSize(find.widgetWithText(ElevatedButton, 'Buka Materi'));
      expect(ctaSize.height, greaterThanOrEqualTo(48));

      // Navigasi antar 4 tab melalui NavigationBar
      await tester.tap(find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text('Materi'),
      ));
      await tester.pumpAndSettle();
      expect(find.text('Materi Belajar'), findsOneWidget);

      await tester.tap(find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text('Latihan'),
      ));
      await tester.pumpAndSettle();
      expect(find.text('Paket Latihan & Riwayat'), findsOneWidget);

      await tester.tap(find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text('Live Class'),
      ));
      await tester.pumpAndSettle();
      expect(find.text('Jadwal Live Class (WITA)'), findsOneWidget);

      // Pastikan tidak ada FlutterError / RenderFlex overflow
      expect(tester.takeException(), isNull);
    },
  );
}
