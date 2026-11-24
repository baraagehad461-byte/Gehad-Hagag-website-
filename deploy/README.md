# نشر موقع الكاتب جهاد حجاج

الواجهة Vite ثابتة على Vercel. حاوية Docker واحدة على Sohail Services بتشغّل Express وPostgreSQL. حاوية الخدمة بتربط الـAPI على loopback، وPostgreSQL متاح من Unix socket داخلها فقط، من غير منفذ TCP. قاعدة البيانات والكتب ليهم Docker volumes مستقلة عن عمر الحاوية.

## تجهيز الإنتاج

1. جهّز نطاق الواجهة ونطاق الـAPI بشهادات HTTPS. أضف نطاق الواجهة المعتمد في Firebase Authentication وشغّل Google provider. استعمل إعداد Web App لنفس قيمة `FIREBASE_PROJECT_ID`، وحط إيميل Google المتحقق منه لمالك الموقع في `INITIAL_SUPER_ADMIN_EMAIL`.
2. اعمل ملف إعداد للسيرفر من `deploy/compose.env.example` بصلاحية 600. اكتب كلمات مرور مستقلة من مولّد عشوائي. خلي `APP_URL` عنوان الواجهة، و`ALLOWED_ORIGINS` العناوين الدقيقة المفصولة بفواصل، من غير slash في الآخر.
3. على Sohail Services استخدم `sudo docker -H unix:///run/docker-batch.sock`. فحص الإعداد قبل التشغيل مطلوب. شغّل المشروع باسم ثابت، وراجع healthcheck. أول تشغيل بيطبّق migration داخل معاملة. استيراد داتا قديمة لازم ينتهي في نسخة معزولة أولًا.
   
   ```sh
   sudo docker -H unix:///run/docker-batch.sock buildx build --network host --allow network.host --load -f deploy/Dockerfile -t gehad-backend:local .
   sudo docker -H unix:///run/docker-batch.sock compose --env-file /path/to/compose.env -p gehad -f deploy/compose.yaml config --quiet
   sudo docker -H unix:///run/docker-batch.sock compose --env-file /path/to/compose.env -p gehad -f deploy/compose.yaml up --no-build -d --wait
   curl --fail http://127.0.0.1:18140/healthz
   ```

4. اربط نطاق الـAPI في Caddy بالـport اللي اخترته. استخدم المثال في `Caddyfile.example`، واختبر الـconfig المدمج قبل reload. حافظ على Range وContent-Range من غير تحويل للملف، ومتسجلش query بتاع تصريح معاينة المسودة.
5. اضبط في Vercel متغيري البناء `VITE_API_ORIGIN` للـAPI و`VITE_FIREBASE_CONFIG` لإعداد Firebase Web App بصيغة JSON. للداتا وكلمات المرور مكانها على السيرفر. الـSPA بتدعم فتح `/admin` وصفحات الكتب مباشرة.
6. جرّب تسجيل دخول المالك، رفع كتاب PDF ونشره، وبعدها فتح القراءة والتحميل من نافذة خاصة. القراءة في تبويب المتصفح، والباك إند بيدعم Range. معاينة المسودات لها تصريح خاص بالكتاب صالح لعشر دقايق.

## النسخ الاحتياطي

خزّن النسخة في مسار بصلاحيات مقيدة وعلى وسيط منفصل عن أقراص الحاوية. ابدأ بنسخة قاعدة البيانات وبعدها ملفات الرفع. استعمل نفس الكوميت ونفس نسخة PostgreSQL مع استرجاع تجريبي.

```sh
umask 077
docker compose --env-file /path/to/compose.env -p gehad -f deploy/compose.yaml exec -T --user postgres backend pg_dump -h /var/run/gehad-postgres -Fc -U postgres gehad > gehad.pg.dump
docker compose --env-file /path/to/compose.env -p gehad -f deploy/compose.yaml exec -T backend tar -C /var/lib/gehad/uploads -czf - . > gehad.uploads.tar.gz
```

استرجع البيانات والـuploads على Docker project جديد. نسخة قاعدة البيانات الفارغة النهائية بتحتوي على المخطط بالفعل، فبعد التأكد إنها لسه فاضية استخدم `pg_restore --data-only --schema=public --exit-on-error` للـdump. طلّع التار جوه مسار الرفع في نفس المشروع وتأكد من صلاحيات ملفات الرفع. راجع عدّ الكتب، جرّب قراءة كتاب وتحميله، وافتح لوحة الإدارة. أمر إعادة بناء الحاوية العادي بيحافظ على الـvolumes.

حدود الحاوية الحالية ٢ CPU و١٫٥ GiB RAM للخدمتين مع بعض. راقب `docker stats` أثناء اختبار الضغط. تغيير نسخة PostgreSQL الكبرى محتاج إجراء ترقية منفصل.
