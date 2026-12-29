package com.smartguardai;

import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.pdf.PrintedPdfDocument;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;

final class InspectionPrintAdapter extends PrintDocumentAdapter {
    private final String content;
    private final android.content.Context context;
    private PrintAttributes attributes;
    private final List<String> lines = new ArrayList<>();
    private int perPage = 1;
    private int pages = 1;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    InspectionPrintAdapter(android.content.Context context, String content) { this.context = context; this.content = content; paint.setTextSize(11); }

    @Override public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
        CancellationSignal cancellationSignal, LayoutResultCallback callback, Bundle extras) {
        if (cancellationSignal.isCanceled()) { callback.onLayoutCancelled(); return; }
        attributes = newAttributes;
        lines.clear();
        PrintedPdfDocument document = null;
        try {
            document = new PrintedPdfDocument(context, attributes);
            android.graphics.Rect rect = document.getPageContentRect();
            int width = Math.max(40, rect.width() - 24);
            perPage = Math.max(1, (rect.height() - 48) / 15);
            for (String line : content.split("\\n", -1)) {
                if (line.isEmpty()) { lines.add(""); continue; }
                String rest = line;
                while (!rest.isEmpty()) {
                    int fit = Math.max(1, paint.breakText(rest, true, width, null));
                    if (fit < rest.length()) {
                        int space = rest.lastIndexOf(' ', fit - 1);
                        if (space > 0) fit = space;
                    }
                    lines.add(rest.substring(0, fit));
                    rest = rest.substring(fit).trim();
                }
            }
            pages = Math.max(1, (lines.size() + perPage - 1) / perPage);
            callback.onLayoutFinished(new PrintDocumentInfo.Builder("SmartGuard_Inspection.pdf")
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).setPageCount(pages).build(), true);
        } catch (RuntimeException error) { callback.onLayoutFailed("Could not prepare inspection report."); }
        finally { if (document != null) document.close(); }
    }

    @Override public void onWrite(PageRange[] ranges, ParcelFileDescriptor destination,
        CancellationSignal cancellationSignal, WriteResultCallback callback) {
        List<PageRange> written = new ArrayList<>();
        PrintedPdfDocument document = null;
        try (FileOutputStream output = new FileOutputStream(destination.getFileDescriptor())) {
            document = new PrintedPdfDocument(context, attributes);
            for (int number = 0; number < pages; number++) {
                if (cancellationSignal.isCanceled()) { callback.onWriteCancelled(); return; }
                boolean selected = false;
                for (PageRange range : ranges) if (number >= range.getStart() && number <= range.getEnd()) selected = true;
                if (!selected) continue;
                PdfDocument.Page page = document.startPage(number);
                android.graphics.Rect area = page.getInfo().getContentRect();
                int x = area.left + 12, y = area.top + 20;
                for (int row = number * perPage; row < Math.min(lines.size(), (number + 1) * perPage); row++) {
                    page.getCanvas().drawText(lines.get(row), x, y, paint); y += 15;
                }
                page.getCanvas().drawText("SmartGuard AI · page " + (number + 1) + " / " + pages, x, area.bottom - 10, paint);
                document.finishPage(page);
                written.add(new PageRange(number, number));
            }
            document.writeTo(output);
            callback.onWriteFinished(written.toArray(new PageRange[0]));
        } catch (Exception failure) { callback.onWriteFailed("Could not write report."); }
        finally { if (document != null) document.close(); }
    }
}
