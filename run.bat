@echo off
setlocal

if not exist out mkdir out

javac --add-modules jdk.httpserver -cp "lib\mariadb-java-client-4.0.0.jar" -d out src\main\java\enquirytracker\*.java
if errorlevel 1 exit /b 1

java --add-modules jdk.httpserver -cp "out;lib\mariadb-java-client-4.0.0.jar" enquirytracker.Main
