package com.smartguardai;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;
import android.content.Context;

final class DeferredForecast {
    private static final long DAY = 86400000L;
    private static double median(List<Double> values) {
        Collections.sort(values);
        int n = values.size();
        return n % 2 == 0 ? (values.get(n/2-1)+values.get(n/2))/2 : values.get(n/2);
    }
    private static double slope(List<Long> x, List<Double> y, int n) {
        List<Double> slopes = new ArrayList<>();
        for (int i=0;i<n;i++) for (int j=i+1;j<n;j++)
            slopes.add((y.get(j)-y.get(i))/((double)(x.get(j)-x.get(i))/DAY));
        return median(slopes);
    }
    static void evaluate(Context context) {
        long now = System.currentTimeMillis();
        try (HealthHistoryDatabase history = new HealthHistoryDatabase(context)) {
            JSONArray rows = new JSONArray(history.read("health_sample", now-30*DAY, 120000));
            Map<Long,List<Double>> groups = new TreeMap<>();
            for (int i=0;i<rows.length();i++) {
                JSONObject row = new JSONObject(rows.getString(i));
                long timestamp = row.optLong("timestamp", 0);
                double value = row.optDouble("storageAvailable", Double.NaN) / (1024d*1024*1024);
                if (timestamp<=0 || timestamp>now || !Double.isFinite(value) || value<0) continue;
                long bucket = timestamp/DAY*DAY;
                groups.computeIfAbsent(bucket, key->new ArrayList<>()).add(value);
            }
            List<Long> x = new ArrayList<>();
            List<Double> y = new ArrayList<>();
            for (Map.Entry<Long,List<Double>> group : groups.entrySet()) {
                if (group.getValue().size()<3) continue;
                x.add(group.getKey()); y.add(median(group.getValue()));
            }
            int n=x.size();
            if (n<8 || now-x.get(n-1)>2*DAY || x.get(n-1)-x.get(0)<7*DAY) return;
            for (int i=1;i<n;i++) if(x.get(i)-x.get(i-1)>3*DAY) return;
            int training = n*3/4;
            double prior = slope(x,y,training), full = slope(x,y,n);
            if (prior>=0 || full>=0 || y.get(n-1)<=1) return;
            List<Double> intercepts = new ArrayList<>();
            for(int i=0;i<training;i++) intercepts.add(y.get(i)-prior*((double)(x.get(i)-x.get(0))/DAY));
            double intercept=median(intercepts), mae=0;
            for(int i=training;i<n;i++) mae+=Math.abs(intercept+prior*((double)(x.get(i)-x.get(0))/DAY)-y.get(i));
            mae/=n-training;
            double speed=-full, span=(double)(x.get(n-1)-x.get(0))/DAY;
            double uncertainty=Math.max(Math.abs(full-prior),Math.max(mae/span,speed*0.1));
            if(mae>1 || speed<=uncertainty || speed*span<0.25) return;
            double eta=(y.get(n-1)-1)/speed;
            double upper=(y.get(n-1)-1+mae)/(speed-uncertainty);
            if(eta>span*4 || upper>30) return;
            HealthSamplingJob.alert(history.getWritableDatabase(),"Forecast: Critical storage pressure",
                String.format(java.util.Locale.US,"Daily storage trend indicates 1 GiB free may be reached in about %.1f days if conditions continue. This is an advisory estimate.",eta),now);
        } catch (Exception ignored) {
            // Unsupported or insufficient background readings must not generate predictions.
        }
    }
}
