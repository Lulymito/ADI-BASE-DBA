from flask import Flask, render_template, jsonify, request
import pyodbc
import bcrypt
import random
import string

app = Flask(__name__)

def get_db_connection():
    try:
        conn = pyodbc.connect(
            'DRIVER={ODBC Driver 17 for SQL Server};'
            'SERVER=LynuxP\\MSSQLSERVER01;' 
            'DATABASE=ADI_BASE;'
            'Trusted_Connection=yes;'
        )
        return conn
    except Exception as e:
        print(f"ERROR DE CONEXION: {e}")
        return None

def registrar_bitacora(accion, detalle):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO BitacoraActividad (IdUsuario, Accion, Detalle, DireccionIP) 
            VALUES (1, ?, ?, '127.0.0.1')
        """, (accion, detalle))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"Error en bitacora: {e}")

@app.route('/')
def index():
    return render_template('index.html')

# ==========================================
# LOGIN (MODIFICADO PARA VERIFICAR ACTIVO)
# ==========================================
@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    correo = data.get('correo')
    password_ingresada = data.get('password').encode('utf-8')
    
    conn = get_db_connection()
    if not conn: return jsonify({"error": "Error de conexión a BD"}), 500
    
    cursor = conn.cursor()
    # Traemos también el campo Activo
    cursor.execute("SELECT NombreCompleto, PasswordHash, Activo FROM Usuarios WHERE Correo = ?", (correo,))
    user = cursor.fetchone()
    conn.close()
    
    if user:
        hash_guardado = user[1].encode('utf-8')
        try:
            if bcrypt.checkpw(password_ingresada, hash_guardado):
                # Verificar si está activo
                if not user[2]:
                    return jsonify({"success": False, "error": "Tu cuenta está pendiente de aprobación por un administrador."})
                
                registrar_bitacora("Inicio de Sesión", f"El usuario {correo} accedió al sistema.")
                return jsonify({"success": True, "nombre": user[0]})
        except Exception as e:
            print(f"Error al comparar hash: {e}")
            return jsonify({"success": False, "error": "Error interno de seguridad"})
            
    return jsonify({"success": False, "error": "Credenciales incorrectas"})

# ==========================================
# REGISTRO Y APROBACIÓN DE USUARIOS
# ==========================================
@app.route('/api/registro', methods=['POST'])
def registrar_usuario():
    d = request.get_json()
    nombre = d.get('nombre')
    correo = d.get('correo')
    password = d.get('password')

    if not nombre or not correo or not password:
        return jsonify({"success": False, "error": "Todos los campos son obligatorios"})

    password_hash = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT IdUsuario FROM Usuarios WHERE Correo = ?", (correo,))
        if cursor.fetchone():
            return jsonify({"success": False, "error": "El correo ya está registrado"})

        # Insertamos el usuario con Activo = 0 y el rol 'Pendiente' (IdRol = 4)
        cursor.execute("""
            INSERT INTO Usuarios (NombreCompleto, Correo, PasswordHash, IdRol, Activo)
            VALUES (?, ?, ?, 4, 0)
        """, (nombre, correo, password_hash))
        conn.commit()
        
        return jsonify({"success": True, "message": "Tu cuenta ha sido creada y está pendiente de aprobación."})
    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/usuarios-pendientes')
def api_usuarios_pendientes():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.IdUsuario, u.NombreCompleto, u.Correo, u.FechaCreacion
        FROM Usuarios u
        JOIN Roles r ON u.IdRol = r.IdRol
        WHERE r.NombreRol = 'Pendiente' AND u.Activo = 0
    """)
    data = [{"id": r[0], "nombre": r[1], "correo": r[2], "fecha": str(r[3])[:19]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/aprobar-usuario', methods=['POST'])
def aprobar_usuario():
    d = request.get_json()
    id_usuario = d.get('id')
    id_rol = d.get('id_rol', 1)

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Primero obtenemos el nombre del usuario para la bitácora
        cursor.execute("SELECT NombreCompleto, Correo FROM Usuarios WHERE IdUsuario = ?", (id_usuario,))
        user_data = cursor.fetchone()
        nombre_solicitante = user_data[0] if user_data else f"ID {id_usuario}"
        
        # Actualizamos al usuario
        cursor.execute("UPDATE Usuarios SET Activo = 1, IdRol = ? WHERE IdUsuario = ?", (id_rol, id_usuario))
        conn.commit()
        
        # Registramos en la bitácora (IdUsuario 1 = admin_DBA que está haciendo la acción)
        registrar_bitacora("Aprobación de Usuario", f"El administrador aprobó el acceso para {nombre_solicitante} y le asignó el Rol ID {id_rol}.")
        
        return jsonify({"success": True})
    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/rechazar-usuario', methods=['POST'])
def rechazar_usuario():
    d = request.get_json()
    id_usuario = d.get('id')
    
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Obtenemos el nombre del usuario antes de eliminarlo
        cursor.execute("SELECT NombreCompleto FROM Usuarios WHERE IdUsuario = ?", (id_usuario,))
        user_data = cursor.fetchone()
        nombre_solicitante = user_data[0] if user_data else f"ID {id_usuario}"

        # Eliminamos al usuario
        cursor.execute("DELETE FROM Usuarios WHERE IdUsuario = ? AND Activo = 0", (id_usuario,))
        conn.commit()
        
        # Registramos en la bitácora (IdUsuario 1 = admin_DBA que está haciendo la acción)
        registrar_bitacora("Rechazo de Usuario", f"El administrador rechazó y eliminó la solicitud de acceso de {nombre_solicitante}.")
        
        return jsonify({"success": True})
    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

# ==========================================
# RECUPERACIÓN DE CONTRASEÑA (SIMULADA)
# ==========================================
@app.route('/api/recuperar-password', methods=['POST'])
def recuperar_password():
    d = request.get_json()
    correo = d.get('correo')

    if not correo:
        return jsonify({"success": False, "error": "El correo es obligatorio"})

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT IdUsuario FROM Usuarios WHERE Correo = ?", (correo,))
        user = cursor.fetchone()
        if not user:
            return jsonify({"success": False, "error": "El correo no está registrado"})

        temp_password = ''.join(random.choices(string.ascii_letters + string.digits, k=8))
        password_hash = bcrypt.hashpw(temp_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

        cursor.execute("UPDATE Usuarios SET PasswordHash = ? WHERE Correo = ?", (password_hash, correo))
        
        cursor.execute("""
            INSERT INTO EventosSeguridad (IdUsuario, TipoEvento, Mensaje, DireccionIP, FechaHora)
            VALUES (?, 'Recuperación de Contraseña', 'Se generó una contraseña temporal', '127.0.0.1', GETDATE())
        """, (user[0],))
        
        conn.commit()
        return jsonify({"success": True, "temp_password": temp_password})
    except Exception as e:
        conn.rollback()
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

# ==========================================
# MÓDULO DE PLANEACIÓN DE CAPACIDAD
# ==========================================
@app.route('/api/planeacion')
def api_planeacion():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT 
            i.Alias, m.UsoCPU, m.UsoMemoria, m.EspacioDatosUsadoMB, m.EspacioLogUsadoMB,
            p.ProyeccionCrecimientoMensualMB, p.NivelRiesgo
        FROM Instancias i
        LEFT JOIN MetricasRendimiento m ON i.IdInstancia = m.IdInstancia
        LEFT JOIN ProyeccionesCapacidad p ON i.IdInstancia = p.IdInstancia
        WHERE m.IdMetrica = (
            SELECT MAX(IdMetrica) FROM MetricasRendimiento WHERE IdInstancia = i.IdInstancia
        )
    """)
    resultados = cursor.fetchall()
    data = []
    for r in resultados:
        cpu = float(r[1]) if r[1] else 0
        mem = float(r[2]) if r[2] else 0
        disco_usado = float(r[3] + r[4]) if r[3] and r[4] else 0
        disco_total = 100000
        
        color_cpu = "🟢" if cpu < 60 else ("🟡" if cpu < 85 else "🔴")
        color_mem = "🟢" if mem < 60 else ("🟡" if mem < 85 else "🔴")
        porcentaje_disco = (disco_usado / disco_total) * 100 if disco_total > 0 else 0
        color_disco = "🟢" if porcentaje_disco < 60 else ("🟡" if porcentaje_disco < 85 else "🔴")
        
        proyeccion = float(r[5]) if r[5] else (disco_usado * 0.05)
        
        data.append({
            "alias": r[0],
            "cpu": f"{cpu}% {color_cpu}",
            "ram": f"{mem}% {color_mem}",
            "disco": f"{disco_usado:,.0f} MB / 100,000 MB {color_disco}",
            "proyeccion": f"{proyeccion:,.0f} MB/mes",
            "riesgo": r[6] if r[6] else ("Alto" if porcentaje_disco > 85 else ("Medio" if porcentaje_disco > 60 else "Bajo"))
        })
    conn.close()
    return jsonify(data)

# ==========================================
# HISTORIAL DE NAVEGACIÓN
# ==========================================
@app.route('/api/historial')
def api_historial():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT PaginaVisitada, FechaVisita FROM HistorialNavegacion WHERE IdUsuario = 1 ORDER BY FechaVisita DESC")
    data = [{"pagina": r[0], "fecha": str(r[1])[:19]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

# ==========================================
# ENDPOINTS EXISTENTES (MANTENIDOS)
# ==========================================
@app.route('/api/instancias')
def api_instancias():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT i.Alias, i.DireccionIP, i.VersionEdicion, i.Plataforma, 
               e.HealthScore, e.EstadoConexion, e.UltimoLatido 
        FROM Instancias i 
        LEFT JOIN EstadoInstancia e ON i.IdInstancia = e.IdInstancia
    """)
    data = [{"alias": r[0], "ip": r[1], "version": r[2], "plataforma": r[3], "salud": r[4], "estado": r[5], "latido": str(r[6])[:19]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/usuarios')
def api_usuarios():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.IdUsuario, u.NombreCompleto, u.Correo, r.NombreRol, u.Activo, u.FechaExpiracion 
        FROM Usuarios u 
        JOIN Roles r ON u.IdRol = r.IdRol 
        ORDER BY u.Activo ASC, u.FechaCreacion DESC
    """)
    data = [{"id": r[0], "nombre": r[1], "correo": r[2], "rol": r[3], "activo": "Sí" if r[4] else "No", "expiracion": str(r[5])[:10] if r[5] else "-"} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/lista-usuarios')
def api_lista_usuarios():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT NombreCompleto, Correo FROM Usuarios WHERE Activo = 1")
    data = [{"nombre": r[0], "correo": r[1]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/basesdedatos')
def api_basesdedatos():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT NombreBD, ModeloRecuperacion, Estado, TamanoMB, UsoCPU, LatenciaIOStall, UsoMemoriaMB FROM BasesDeDatos")
    data = [{"nombre": r[0], "modelo": r[1], "estado": r[2], "tamano": f"{r[3]:,.2f} MB", "cpu": f"{r[4]}%", "io": r[5], "memoria": f"{r[6]:,.2f} MB" if r[6] else "0 MB"} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/lista-bd')
def api_lista_bd():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT NombreBD FROM BasesDeDatos")
    data = [{"nombre": r[0]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/consultas')
def api_consultas():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT Identificador, NombreObjeto, BaseDeDatos, PorcentajeMejora, Recomendacion, FechaAnalisis FROM ConsultasOptimizadas")
    data = [{"id": r[0], "objeto": r[1], "bd": r[2], "mejora": f"{r[3]}%", "recomendacion": r[4], "fecha": str(r[5])[:19]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/respaldos')
def api_respaldos():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT IdRespaldo, BaseDeDatos, TipoRespaldo, Estado, TamanoMB, Opciones, RutaArchivo FROM Respaldos")
    data = [{"id": r[0], "bd": r[1], "tipo": r[2], "estado": r[3], "tamano": f"{r[4]:,.2f} MB", "opciones": r[5], "ruta": r[6]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/eliminar-respaldo/<int:id>', methods=['DELETE'])
def eliminar_respaldo(id):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT BaseDeDatos FROM Respaldos WHERE IdRespaldo = ?", (id,))
        row = cursor.fetchone()
        nombre_bd = row[0] if row else "Desconocida"
        
        cursor.execute("DELETE FROM Respaldos WHERE IdRespaldo = ?", (id,))
        conn.commit()
        registrar_bitacora("Eliminación de Respaldo", f"Se eliminó el respaldo de {nombre_bd}")
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/restaurar-respaldo', methods=['POST'])
def restaurar_respaldo():
    d = request.get_json()
    registrar_bitacora("Restauración de Respaldo", f"Se restauró la BD {d['bd']} desde el archivo {d['ruta']}")
    return jsonify({"success": True})

@app.route('/api/alertas')
def api_alertas():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT IdAlerta, Origen, IdentificadorError, NivelSeveridad, Mensaje, FechaHora, Leida FROM Alertas")
    data = [{"id": r[0], "origen": r[1], "error": r[2], "severidad": r[3], "mensaje": r[4], "fecha": str(r[5])[:19], "leida": r[6]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/alertas-no-leidas')
def api_alertas_no_leidas():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM Alertas WHERE Leida = 0")
    count = cursor.fetchone()[0]
    conn.close()
    return jsonify({"count": count})

@app.route('/api/marcar-alerta-leida/<int:id_alerta>', methods=['POST'])
def marcar_alerta_leida(id_alerta):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("UPDATE Alertas SET Leida = 1 WHERE IdAlerta = ?", (id_alerta,))
        conn.commit()
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/bitacora')
def api_bitacora():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT u.NombreCompleto, b.Accion, b.Detalle, b.FechaHora, b.DireccionIP 
        FROM BitacoraActividad b 
        JOIN Usuarios u ON b.IdUsuario = u.IdUsuario 
        ORDER BY b.FechaHora DESC
    """)
    data = [{"usuario": r[0], "accion": r[1], "detalle": r[2], "fecha": str(r[3])[:19], "ip": r[4]} for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/nueva-instancia', methods=['POST'])
def nueva_instancia():
    d = request.get_json()
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            INSERT INTO Instancias (Alias, DireccionIP, Puerto, Plataforma, ModoAutenticacion, VersionEdicion, UsuarioConexion, EstadoMonitoreo)
            OUTPUT INSERTED.IdInstancia
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Activo')
        """, (d['alias'], d['ip'], d['puerto'], d['plataforma'], d['auth'], d['version'], d['usuario']))
        
        nuevo_id = cursor.fetchone()[0]
        
        cursor.execute("""
            INSERT INTO EstadoInstancia (IdInstancia, UltimoLatido, EstadoConexion, HealthScore) 
            VALUES (?, GETDATE(), 'Online', 100)
        """, (nuevo_id,))
        
        conn.commit()
        registrar_bitacora("Alta de Instancia", f"Se enroló el servidor {d['alias']}")
        return jsonify({"success": True})
    except Exception as e:
        conn.rollback() 
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/nuevo-respaldo', methods=['POST'])
def nuevo_respaldo():
    d = request.get_json()
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            INSERT INTO Respaldos (IdInstancia, BaseDeDatos, TipoRespaldo, Destino, TamanoMB, Opciones, Estado, SolicitadoPor, RutaArchivo)
            VALUES (1, ?, ?, ?, 1000.00, 'Compresión', 'Exitoso', 1, 'C:\\Backups\\Nuevo_Respaldo.bak')
        """, (d['bd'], d['tipo'], d['destino']))
        conn.commit()
        registrar_bitacora("Nuevo Respaldo", f"Se respaldó la BD {d['bd']}")
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

@app.route('/api/accion-bd', methods=['POST'])
def accion_bd():
    d = request.get_json()
    accion = d.get('accion')
    nombre_bd = d.get('nombre_bd')
    
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        if accion == "excluir":
            # Lo marcamos como excluido en la BD
            cursor.execute("UPDATE BasesDeDatos SET ExcluidaDeMonitoreo = 1 WHERE NombreBD = ?", (nombre_bd,))
            mensaje = f"La BD {nombre_bd} fue excluida del monitoreo."
        elif accion == "copiar":
            mensaje = f"Se ha creado una copia de seguridad de la BD {nombre_bd}."
        elif accion == "snapshot":
            mensaje = f"Se ha generado un Snapshot de la BD {nombre_bd}."
        
        conn.commit()
        # Registramos en la bitácora real de la BD
        registrar_bitacora(f"Acción en BD: {accion.upper()}", mensaje)
        
        return jsonify({"success": True, "mensaje": mensaje})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

# ==========================================
# NUEVOS MÓDULOS (ÚLTIMOS 4)
# ==========================================

@app.route('/api/desempeno')
def api_desempeno():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT i.Alias, m.UsoCPU, m.UsoMemoria, m.EspacioDatosUsadoMB, m.FechaCaptura 
        FROM MetricasRendimiento m
        JOIN Instancias i ON m.IdInstancia = i.IdInstancia
        ORDER BY m.FechaCaptura DESC
    """)
    data = [{
        "alias": r[0], 
        "cpu": f"{r[1]}%", 
        "ram": f"{r[2]}%", 
        "disco": f"{r[3]} MB", 
        "fecha": str(r[4])[:19]
    } for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/recomendaciones')
def api_recomendaciones():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT i.Alias, r.Titulo, r.Descripcion, r.FechaGeneracion 
        FROM Recomendaciones r
        JOIN Instancias i ON r.IdInstancia = i.IdInstancia
        ORDER BY r.FechaGeneracion DESC
    """)
    data = [{
        "alias": r[0], 
        "titulo": r[1], 
        "descripcion": r[2], 
        "fecha": str(r[3])[:19]
    } for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/trazas')
def api_trazas():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT i.Alias, t.ObjetoInvolucrado, t.EventoCapturado, t.FechaCaptura 
        FROM AnalisisTrazas t
        JOIN Instancias i ON t.IdInstancia = i.IdInstancia
        ORDER BY t.FechaCaptura DESC
    """)
    data = [{
        "alias": r[0], 
        "objeto": r[1], 
        "evento": r[2], 
        "fecha": str(r[3])[:19]
    } for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/clasificacion')
def api_clasificacion():
    conn = get_db_connection()
    cursor = conn.cursor()
    # Simulamos la clasificación cruzando bases de datos y su modelo de recuperación
    cursor.execute("""
        SELECT NombreBD, ModeloRecuperacion, Estado, TamanoMB 
        FROM BasesDeDatos
    """)
    data = [{
        "bd": r[0], 
        "tipo_dato": "Confidencial" if r[1] == "Completo" else "Público/Interno", 
        "estado": r[2], 
        "tamano": f"{r[3]} MB"
    } for r in cursor.fetchall()]
    conn.close()
    return jsonify(data)

@app.route('/api/crear-ticket', methods=['POST'])
def crear_ticket():
    d = request.get_json()
    id_instancia = d.get('id_instancia')
    titulo = d.get('titulo')
    descripcion = d.get('descripcion')
    id_usuario = 1 # Asumimos que el admin_DBA (ID 1) lo está creando

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Obtenemos el nombre del usuario que lo creó
        cursor.execute("SELECT NombreCompleto FROM Usuarios WHERE IdUsuario = ?", (id_usuario,))
        nombre_user = cursor.fetchone()[0]

        # Insertamos la recomendación (Ticket)
        cursor.execute("""
            INSERT INTO Recomendaciones (IdInstancia, Titulo, Descripcion, FechaGeneracion)
            VALUES (?, ?, ?, GETDATE())
        """, (id_instancia, titulo, f"[Ticket abierto por {nombre_user}] " + descripcion))
        conn.commit()

        registrar_bitacora("Ticket de Observación", f"El usuario {nombre_user} abrió el ticket: {titulo}")
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})
    finally:
        conn.close()

if __name__ == '__main__':
    app.run(debug=True)