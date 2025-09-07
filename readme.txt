selfmarket


!!! issues regarding providing apks will not be addressed !!!


android market reference custom server. tested launching on v1.71 (android 2.1)
and v2.2.6 (android 2.3)
does NOT handle google authorization. this part was patched out for testing.

(^^ patch completeGetAuthToken and getAuthTokenBlocking to return a string.
this will let you cancel out of google sign in within the app and proceed anyway)

patch vending/api/ApiRequest urls within the apk code to direct to your server.
(make sure to replace https with http for development!!)

uses testdata.json for storage of apps to be displayed. this file is populated
by example data.

you're encouraged to implement a data pulling system of your own using
the same structure as the example json.

hf.